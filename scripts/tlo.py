#!/usr/bin/env python3
"""Usuwanie tła ze zdjęć ubrań dla aplikacji Szafa.

Model: IS-Net (isnet-general-use, ten sam co w bibliotece rembg), uruchamiany
przez onnxruntime na CPU. Potrzebne pakiety: onnxruntime, numpy, pillow.

Polecenia:
  run    IN_DIR OUT_DIR             -> dla każdego zdjęcia <id_zasobu>.* w IN_DIR zapisuje
                                       OUT_DIR/<id>.webp (przezroczyste tło, maks. 1280 px),
                                       OUT_DIR/<id>_m.webp (miniatura 360 px) i OUT_DIR/wyniki.json
  writes PLAN UPLOADS WYNIKI OUT    -> zapisuje do OUT listę zapisów dla ArtifactData (action "batch")

PLAN = {"items": [{"id", "version", "assetId", "thumbId", "origId"}]} (ubrania z bgQueue == true),
UPLOADS = {"<nazwa pliku .webp>": "<url /_blob/... albo id zasobu>"}.
Źródłem jest origId (pełne zdjęcie), a gdy go nie ma, assetId.
"""
import glob
import json
import os
import re
import sys
import urllib.request

MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
MODEL_PATH = os.path.expanduser("~/.cache/szafa/isnet-general-use.onnx")
SIZE = 1024
MAX_SIDE = 1280
THUMB = 360


def get_session():
    import onnxruntime as ort
    if not os.path.exists(MODEL_PATH):
        os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
        tmp = MODEL_PATH + ".part"
        urllib.request.urlretrieve(MODEL_URL, tmp)
        os.replace(tmp, MODEL_PATH)
    return ort.InferenceSession(MODEL_PATH, providers=["CPUExecutionProvider"])


def predict_mask(sess, img):
    import numpy as np
    from PIL import Image
    im = img.convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a = a / max(float(a.max()), 1e-6) - 0.5
    x = a.transpose(2, 0, 1)[None].astype(np.float32)
    pred = sess.run(None, {sess.get_inputs()[0].name: x})[0][0, 0]
    pred = (pred - pred.min()) / max(float(pred.max() - pred.min()), 1e-6)
    m = Image.fromarray((pred * 255).astype(np.uint8)).resize(img.size, Image.LANCZOS)
    m = np.asarray(m).astype(np.float32) / 255.0
    # Usuń mgiełkę i wzmocnij krawędź, zachowując miękkie przejście.
    m = np.clip((m - 0.12) / 0.76, 0.0, 1.0)
    return m


def process(sess, path, out_dir, name):
    import numpy as np
    from PIL import Image, ImageOps
    img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    if max(img.size) > 2048:
        img.thumbnail((2048, 2048), Image.LANCZOS)
    m = predict_mask(sess, img)
    cover = float((m > 0.5).mean())
    if cover < 0.02 or cover > 0.97:
        return {"ok": False, "reason": "nie znaleziono ubrania" if cover < 0.02 else "cały obraz to obiekt", "cover": round(cover, 3)}
    ys, xs = np.where(m > 0.1)
    h, w = m.shape
    pad = int(0.03 * max(w, h))
    box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad))
    rgba = img.copy()
    rgba.putalpha(Image.fromarray((m * 255).astype(np.uint8)))
    rgba = rgba.crop(box)
    main = rgba.copy()
    main.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    main.save(os.path.join(out_dir, name + ".webp"), "WEBP", quality=86, method=5)
    th = rgba.copy()
    th.thumbnail((THUMB, THUMB), Image.LANCZOS)
    th.save(os.path.join(out_dir, name + "_m.webp"), "WEBP", quality=80, method=5)
    return {"ok": True, "cover": round(cover, 3)}


def cmd_run(in_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    files = [f for f in sorted(glob.glob(os.path.join(in_dir, "*"))) if os.path.isfile(f)]
    res = {}
    if files:
        sess = get_session()
        for f in files:
            name = os.path.splitext(os.path.basename(f))[0]
            try:
                res[name] = process(sess, f, out_dir, name)
            except Exception as e:  # uszkodzony plik, nieznany format
                res[name] = {"ok": False, "reason": str(e)[:200]}
            print(name, res[name], file=sys.stderr)
    with open(os.path.join(out_dir, "wyniki.json"), "w", encoding="utf-8") as fh:
        json.dump(res, fh, ensure_ascii=False, indent=1)
    print(json.dumps({"ok": sum(1 for r in res.values() if r["ok"]), "fail": sum(1 for r in res.values() if not r["ok"])}))


def asset_id(v):
    """URL albo id zasobu -> samo id (część po /_blob/ albo ostatni segment)."""
    v = str(v).strip()
    m = re.search(r"/_blob/([^/?#]+)", v)
    return m.group(1) if m else v.rstrip("/").split("/")[-1].split("?")[0]


def cmd_writes(plan_path, uploads_path, results_path, out_path):
    plan = json.load(open(plan_path, encoding="utf-8"))
    ups = {os.path.basename(k): asset_id(v) for k, v in json.load(open(uploads_path, encoding="utf-8")).items()}
    res = json.load(open(results_path, encoding="utf-8"))
    writes, skipped = [], []
    for it in plan["items"]:
        src = it.get("origId") or it.get("assetId")
        r = res.get(src)
        if not src or r is None:
            skipped.append(it["id"])
            continue
        if not r.get("ok"):
            data = {"bgQueue": False, "bgFail": True}
        else:
            main, th = ups.get(src + ".webp"), ups.get(src + "_m.webp")
            if not main or not th:
                skipped.append(it["id"])
                continue
            # Stare wersje (przycięta przez AI, stara miniatura) usunie aplikacja przy następnym otwarciu.
            old = [x for x in (it.get("assetId"), it.get("thumbId")) if x and x != src]
            data = {"assetId": main, "thumbId": th, "origId": src, "bgDone": True, "bgQueue": False,
                    "bgFail": False, "cropped": True, "bgOld": old}
        w = {"op": "update", "collection": "items", "doc_id": it["id"], "data": data}
        if it.get("version") is not None:
            w["if_version"] = int(it["version"])
        writes.append(w)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(writes, fh, ensure_ascii=False, indent=1)
    print(json.dumps({"writes": len(writes), "skipped": skipped}))


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == "run":
        cmd_run(a[1], a[2])
    elif a[0] == "writes":
        cmd_writes(a[1], a[2], a[3], a[4])
    else:
        sys.exit(__doc__)
