"""Máscara da pessoa (rotoscopia) quadro a quadro com o MediaPipe Selfie Segmenter.
Uso: segmask.py entrada.mp4 modelo.tflite saida.mp4  -> vídeo em tons de cinza (branco = pessoa)."""
import sys, cv2, numpy as np, mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

src, model, out = sys.argv[1:4]
cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
opts = vision.ImageSegmenterOptions(
    base_options=mpt.BaseOptions(model_asset_path=model),
    running_mode=vision.RunningMode.VIDEO,
    output_confidence_masks=True, output_category_mask=False)
seg = vision.ImageSegmenter.create_from_options(opts)
wr = cv2.VideoWriter(out, cv2.VideoWriter_fourcc(*'mp4v'), fps, (w, h), isColor=False)
prev = None; i = 0
while True:
    ok, frame = cap.read()
    if not ok: break
    small = cv2.resize(frame, (w // 2, h // 2))
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(small, cv2.COLOR_BGR2RGB))
    res = seg.segment_for_video(img, int(i * 1000 / fps))
    cm = res.confidence_masks
    m = cm[-1].numpy_view() if len(cm) == 1 else 1.0 - cm[0].numpy_view()  # multiclass: 1 - fundo
    m = cv2.resize(m.astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)
    # suaviza no tempo (menos tremido) e endurece a borda
    m = m if prev is None else 0.6 * m + 0.4 * prev
    prev = m
    a = np.clip((m - 0.35) / 0.3, 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), 1.2)
    wr.write((a * 255).astype(np.uint8)); i += 1
wr.release()
print(i, 'quadros')
