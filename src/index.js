import { createRoot } from "react-dom/client";
import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import ReactCrop from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import "./App.css";

const RATIOS = [
  { name: "square", label: "Square (1:1)", aspect: 1 },
  { name: "landscape", label: "Landscape (3:2)", aspect: 3 / 2 },
  { name: "portrait", label: "Portrait (2:3)", aspect: 2 / 3 }
];

function fullCropFor(img) {
  return { unit: "px", x: 0, y: 0, width: img.width, height: img.height };
}

function centeredAspectCrop(aspect, imgW, imgH) {
  const w = imgW / imgH > aspect ? imgH * aspect : imgW;
  const h = imgW / imgH > aspect ? imgH : imgW / aspect;
  return { unit: "px", x: (imgW - w) / 2, y: (imgH - h) / 2, width: w, height: h };
}

function renderToCanvas(canvas, image, crop) {
  const sx = image.naturalWidth / image.width;
  const sy = image.naturalHeight / image.height;
  canvas.width = crop.width * sx;
  canvas.height = crop.height * sy;
  canvas.getContext("2d").drawImage(
    image,
    crop.x * sx, crop.y * sy, crop.width * sx, crop.height * sy,
    0, 0, canvas.width, canvas.height
  );
  return canvas.toDataURL("image/jpeg");
}

function App() {
  const imageRef = useRef(null);
  const canvasRef = useRef(document.createElement("canvas"));
  const rafRef = useRef(null);
  const lockRef = useRef({ locked: false, w: 0, h: 0 });

  const [src, setSrc] = useState(null);
  const [crop, setCrop] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [activeRatio, setActiveRatio] = useState(null);
  const [aspect, setAspect] = useState(undefined);
  const [widthPx, setWidthPx] = useState("");
  const [heightPx, setHeightPx] = useState("");
  const [lockDimensions, setLockDimensions] = useState(false);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const updateDimensions = useCallback((c) => {
    const img = imageRef.current;
    if (!img) return;
    const sx = img.naturalWidth / img.width;
    const sy = img.naturalHeight / img.height;
    setWidthPx(Math.round(c.width * sx));
    setHeightPx(Math.round(c.height * sy));
  }, []);

  const updatePreview = useCallback((c, immediate = false) => {
    const img = imageRef.current;
    if (!img || !c.width || !c.height) return;
    const run = () => setPreviewUrl(renderToCanvas(canvasRef.current, img, c));
    if (immediate) return run();
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(run);
  }, []);

  const onSelectFile = useCallback((e) => {
    if (e.target.files && e.target.files.length > 0) {
      const reader = new FileReader();
      reader.addEventListener("load", () => setSrc(reader.result));
      reader.readAsDataURL(e.target.files[0]);
    }
  }, []);

  const onImageLoaded = useCallback((e) => {
    const img = e.currentTarget;
    imageRef.current = img;
    const fc = fullCropFor(img);
    setCrop(fc);
    setAspect(undefined);
    setActiveRatio(null);
    updateDimensions(fc);
    updatePreview(fc, true);
  }, [updateDimensions, updatePreview]);

  const onCropChange = useCallback((c) => {
    const lock = lockRef.current;
    if (lock.locked) {
      c.width = lock.w;
      c.height = lock.h;
      const img = imageRef.current;
      if (img) {
        c.x = Math.max(0, Math.min(c.x, img.width - c.width));
        c.y = Math.max(0, Math.min(c.y, img.height - c.height));
      }
    }
    setCrop(c);
    updatePreview(c);
    updateDimensions(c);
  }, [updatePreview, updateDimensions]);

  const onCropComplete = useCallback((c) => {
    updatePreview(c, true);
  }, [updatePreview]);

  const toggleLockDimensions = useCallback(() => {
    setLockDimensions((prev) => {
      const next = !prev;
      if (next) {
        setCrop((cur) => {
          lockRef.current = { locked: true, w: cur.width, h: cur.height };
          return cur;
        });
      } else {
        lockRef.current = { locked: false, w: 0, h: 0 };
      }
      return next;
    });
  }, []);

  const setRatio = useCallback((newAspect, name) => {
    const img = imageRef.current;
    if (!img) return;
    const newCrop = centeredAspectCrop(newAspect, img.width, img.height);
    setCrop(newCrop);
    setAspect(newAspect);
    setActiveRatio(name);
    setLockDimensions(false);
    lockRef.current = { locked: false, w: 0, h: 0 };
    updatePreview(newCrop, true);
    updateDimensions(newCrop);
  }, [updatePreview, updateDimensions]);

  const setCustom = useCallback(() => {
    setAspect(undefined);
    setActiveRatio(null);
  }, []);

  const resetCrop = useCallback(() => {
    const img = imageRef.current;
    if (!img) return;
    const fc = fullCropFor(img);
    setCrop(fc);
    setAspect(undefined);
    setActiveRatio(null);
    setLockDimensions(false);
    lockRef.current = { locked: false, w: 0, h: 0 };
    updatePreview(fc, true);
    updateDimensions(fc);
  }, [updatePreview, updateDimensions]);

  const onDimensionChange = useCallback((field, value) => {
    if (lockRef.current.locked) return;
    const num = parseInt(value, 10);
    const img = imageRef.current;

    if (field === "width") setWidthPx(value);
    else setHeightPx(value);

    if (!img || isNaN(num) || num <= 0) return;

    const sx = img.naturalWidth / img.width;
    const sy = img.naturalHeight / img.height;

    setCrop((prev) => {
      const next = { ...prev };
      if (field === "width") {
        next.width = Math.min(num / sx, img.width - next.x);
      } else {
        next.height = Math.min(num / sy, img.height - next.y);
      }
      updatePreview(next);
      return next;
    });
    setAspect(undefined);
    setActiveRatio(null);
  }, [updatePreview]);

  const ratioButtons = useMemo(() => RATIOS.map(({ name, label, aspect: a }) => (
    <button
      key={name}
      className={activeRatio === name ? "active" : ""}
      onClick={() => setRatio(a, name)}
    >
      {label}
    </button>
  )), [activeRatio, setRatio]);

  return (
    <div className="App">
      <div>
        <input type="file" accept="image/*" onChange={onSelectFile} />
      </div>

      {src && (
        <div className="controls">
          <div className="ratio-buttons">
            {ratioButtons}
            <button
              className={!activeRatio ? "active" : ""}
              onClick={setCustom}
            >
              Custom
            </button>
          </div>
          <div className="dimension-inputs">
            <label>
              W
              <input
                type="number"
                min="1"
                value={widthPx}
                disabled={lockDimensions}
                onChange={(e) => onDimensionChange("width", e.target.value)}
              />
              px
            </label>
            <span className="dim-separator">x</span>
            <label>
              H
              <input
                type="number"
                min="1"
                value={heightPx}
                disabled={lockDimensions}
                onChange={(e) => onDimensionChange("height", e.target.value)}
              />
              px
            </label>
            <button className="reset-btn" onClick={resetCrop}>
              Reset
            </button>
          </div>
          <div className="lock-row">
            <label className="lock-label">
              <input
                type="checkbox"
                checked={lockDimensions}
                onChange={toggleLockDimensions}
              />
              Lock dimensions
            </label>
          </div>
        </div>
      )}

      {src && (
        <div className="workspace">
          <div className="cropper-panel">
            <ReactCrop
              crop={crop}
              aspect={aspect}
              ruleOfThirds
              keepSelection
              onComplete={onCropComplete}
              onChange={onCropChange}
            >
              <img
                src={src}
                alt="Source"
                onLoad={onImageLoaded}
                style={{ maxWidth: "100%", maxHeight: "400px" }}
              />
            </ReactCrop>
          </div>
          <div className="preview-panel">
            <h4>Preview</h4>
            {previewUrl && <img alt="Crop" src={previewUrl} />}
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
