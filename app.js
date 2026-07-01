const ASSETS = {
  bgDefault: "./assets/bg-1.png",
  avatar: "./assets/default-avatar.png",
  logo: "./assets/ued-logo.png",
};

const BACKGROUND_PRESETS = [
  { id: "bg-1", name: "背景 1", src: "./assets/bg-1.png" },
  { id: "bg-2", name: "背景 2", src: "./assets/bg-2.jpg" },
  { id: "bg-3", name: "背景 3", src: "./assets/bg-3.jpg" },
  { id: "bg-4", name: "背景 4", src: "./assets/bg-4.jpg" },
  { id: "bg-5", name: "背景 5", src: "./assets/bg-5.jpg" },
  { id: "bg-6", name: "背景 6", src: "./assets/bg-6.jpg" },
  { id: "bg-7", name: "背景 7", src: "./assets/bg-7.jpg" },
  { id: "bg-8", name: "背景 8", src: "./assets/bg-8.jpg" },
];

const AVATAR_CROP_OUTPUT_SIZE = 600;

const DEFAULT_POSTER_DATA = {
  name: "欧阳钦",
  nickname: "小亲",
  department: "UED - 视觉设计师",
  hometown: "广东汕尾",
  school: "中山大学",
  hobbies: "摄影、下厨、欧美电影、韩国音乐、旅游、游泳balabala.....",
  description: "爱抽烟爱打王者农药！新晋铲屎官！刚认识\n很冷酷，熟悉后是话痨~",
  avatarImage: ASSETS.avatar,
  backgroundImage: ASSETS.bgDefault,
  backgroundPresetId: "bg-1",
};

const form = document.querySelector("#posterForm");
const resetBtn = document.querySelector("#resetBtn");
const downloadBtn = document.querySelector("#downloadBtn");
const avatarUpload = document.querySelector("#avatarUpload");
const backgroundUpload = document.querySelector("#backgroundUpload");
const avatarFileName = document.querySelector("#avatarFileName");
const backgroundFileName = document.querySelector("#backgroundFileName");
const backgroundPresetGrid = document.querySelector("#backgroundPresetGrid");
const backgroundPresetStatus = document.querySelector("#backgroundPresetStatus");
const avatarCropModal = document.querySelector("#avatarCropModal");
const avatarCropFrame = document.querySelector("#avatarCropFrame");
const avatarCropImage = document.querySelector("#avatarCropImage");
const avatarCropScale = document.querySelector("#avatarCropScale");
const avatarCropCancel = document.querySelector("#avatarCropCancel");
const avatarCropConfirm = document.querySelector("#avatarCropConfirm");
const avatarCropFileName = document.querySelector("#avatarCropFileName");
const canvas = document.querySelector("#exportCanvas");
const ctx = canvas.getContext("2d");
const exportStatus = document.querySelector("#exportStatus");

const fields = ["name", "nickname", "department", "hometown", "school", "hobbies", "description"];
let posterData = { ...DEFAULT_POSTER_DATA };
let uploadedAvatarUrl = "";
let uploadedBackgroundUrl = "";
let pendingAvatarUrl = "";
let pendingAvatarFileName = "";
let previousFocusedElement = null;
const cropState = {
  image: null,
  cropSize: 0,
  minScale: 1,
  zoom: 1,
  x: 0,
  y: 0,
  dragging: false,
  startPointerX: 0,
  startPointerY: 0,
  startX: 0,
  startY: 0,
  activePointers: new Map(),
  pinching: false,
  pinchStartDistance: 0,
  pinchStartZoom: 1,
  pinchStartX: 0,
  pinchStartY: 0,
  pinchCenterX: 0,
  pinchCenterY: 0,
};

function limitChars(value, maxLength) {
  return Array.from(value || "").slice(0, maxLength).join("");
}

function updateResponsiveScale() {
  const previewScroll = document.querySelector(".preview-scroll");
  const availableWidth = Math.max((previewScroll?.clientWidth || window.innerWidth) - 8, 280);
  const availableHeight = Math.max((previewScroll?.clientHeight || window.innerHeight) - 8, 280);
  const scale = Math.min(1, availableWidth / 750, availableHeight / 1333);
  document.documentElement.style.setProperty("--poster-scale", String(scale));
  document.documentElement.style.setProperty("--poster-scaled-width", `${Math.ceil(750 * scale)}px`);
  document.documentElement.style.setProperty("--poster-scaled-height", `${Math.ceil(1333 * scale)}px`);
}

function $(selector) {
  return document.querySelector(selector);
}

function setFormValues(data) {
  fields.forEach((field) => {
    const input = document.querySelector(`#${field}`);
    input.value = data[field] || "";
  });
}

function getActiveBackgroundName() {
  if (!posterData.backgroundPresetId) return "自定义背景";
  return BACKGROUND_PRESETS.find((preset) => preset.id === posterData.backgroundPresetId)?.name || "背景 1";
}

function updateBackgroundPresetState() {
  document.querySelectorAll(".preset-option").forEach((button) => {
    const isActive = button.dataset.presetId === posterData.backgroundPresetId;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  backgroundPresetStatus.textContent = `当前：${getActiveBackgroundName()}`;
}

function updatePoster() {
  $("#posterName").textContent = limitChars(posterData.name, 5) || "姓名";
  $("#posterNickname").textContent = limitChars(posterData.nickname, 6) || "昵称";
  $("#posterDepartment").textContent = posterData.department || "UED - 交互设计师";
  $("#posterHometown").textContent = posterData.hometown || "籍贯";
  $("#posterSchool").textContent = posterData.school || "学校";
  $("#posterHobbies").textContent = posterData.hobbies || "填写你的兴趣爱好";
  $("#posterDescription").textContent = posterData.description || "简单描述下自己吧";
  $("#posterAvatar").src = posterData.avatarImage || ASSETS.avatar;

  const bgColor = $("#posterBgColor");
  bgColor.src = posterData.backgroundImage || ASSETS.bgDefault;
  bgColor.style.objectFit = "cover";
  updateBackgroundPresetState();
}

function syncFromForm() {
  fields.forEach((field) => {
    const input = document.querySelector(`#${field}`);
    posterData[field] = input.value.trim();
  });
  updatePoster();
}

function revokeUploadedUrl(url) {
  if (url && url.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getCropDrawSize() {
  const scale = cropState.minScale * cropState.zoom;
  return {
    width: cropState.image.naturalWidth * scale,
    height: cropState.image.naturalHeight * scale,
  };
}

function constrainCropPosition() {
  const { width, height } = getCropDrawSize();
  const minX = cropState.cropSize - width;
  const minY = cropState.cropSize - height;
  cropState.x = width <= cropState.cropSize ? (cropState.cropSize - width) / 2 : clamp(cropState.x, minX, 0);
  cropState.y = height <= cropState.cropSize ? (cropState.cropSize - height) / 2 : clamp(cropState.y, minY, 0);
}

function applyCropTransform() {
  if (!cropState.image) return;

  constrainCropPosition();
  const { width, height } = getCropDrawSize();
  avatarCropImage.style.width = `${width}px`;
  avatarCropImage.style.height = `${height}px`;
  avatarCropImage.style.transform = `translate(${cropState.x}px, ${cropState.y}px)`;
}

function setCropZoomAt(nextZoom, focalX, focalY) {
  if (!cropState.image) return;

  const previousZoom = cropState.zoom;
  const previousWidth = cropState.image.naturalWidth * cropState.minScale * previousZoom;
  const previousHeight = cropState.image.naturalHeight * cropState.minScale * previousZoom;
  const pointX = (focalX - cropState.x) / previousWidth;
  const pointY = (focalY - cropState.y) / previousHeight;

  cropState.zoom = clamp(nextZoom, Number(avatarCropScale.min), Number(avatarCropScale.max));
  avatarCropScale.value = String(cropState.zoom);

  const { width, height } = getCropDrawSize();
  cropState.x = focalX - pointX * width;
  cropState.y = focalY - pointY * height;
  applyCropTransform();
}

function initializeCropState() {
  if (!cropState.image) return;

  cropState.cropSize = avatarCropFrame.clientWidth;
  cropState.minScale = Math.max(
    cropState.cropSize / cropState.image.naturalWidth,
    cropState.cropSize / cropState.image.naturalHeight
  );
  cropState.zoom = 1;
  avatarCropScale.value = "1";

  const { width, height } = getCropDrawSize();
  cropState.x = (cropState.cropSize - width) / 2;
  cropState.y = (cropState.cropSize - height) / 2;
  applyCropTransform();
}

function clearPendingAvatar() {
  revokeUploadedUrl(pendingAvatarUrl);
  pendingAvatarUrl = "";
  pendingAvatarFileName = "";
  cropState.image = null;
  cropState.activePointers.clear();
  cropState.dragging = false;
  cropState.pinching = false;
  avatarCropImage.removeAttribute("src");
}

function closeAvatarCrop(shouldClearInput = true) {
  avatarCropModal.hidden = true;
  document.body.classList.remove("crop-open");
  avatarCropFrame.classList.remove("is-dragging");
  cropState.dragging = false;
  cropState.pinching = false;
  cropState.activePointers.clear();
  if (shouldClearInput) {
    avatarUpload.value = "";
  }
  if (previousFocusedElement && typeof previousFocusedElement.focus === "function") {
    previousFocusedElement.focus();
  }
  previousFocusedElement = null;
}

function openAvatarCrop(file) {
  clearPendingAvatar();
  pendingAvatarUrl = URL.createObjectURL(file);
  pendingAvatarFileName = file.name;
  avatarCropFileName.textContent = file.name;
  avatarCropConfirm.disabled = true;

  const image = new Image();
  image.onload = () => {
    cropState.image = image;
    avatarCropImage.src = pendingAvatarUrl;
    previousFocusedElement = document.activeElement;
    avatarCropModal.hidden = false;
    document.body.classList.add("crop-open");
    requestAnimationFrame(() => {
      initializeCropState();
      avatarCropConfirm.disabled = false;
      avatarCropConfirm.focus();
    });
  };
  image.onerror = () => {
    clearPendingAvatar();
    avatarUpload.value = "";
    exportStatus.textContent = "头像图片读取失败，请换一张图片重试。";
  };
  image.src = pendingAvatarUrl;
}

function handleImageUpload(event, kind) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (kind === "avatar") {
    openAvatarCrop(file);
  } else {
    const objectUrl = URL.createObjectURL(file);
    revokeUploadedUrl(uploadedBackgroundUrl);
    uploadedBackgroundUrl = objectUrl;
    posterData.backgroundImage = objectUrl;
    posterData.backgroundPresetId = "";
    backgroundFileName.textContent = file.name;
  }
  updatePoster();
}

function handleCropScaleChange() {
  if (!cropState.image) return;

  setCropZoomAt(Number(avatarCropScale.value), cropState.cropSize / 2, cropState.cropSize / 2);
}

function getFramePoint(event) {
  const frameRect = avatarCropFrame.getBoundingClientRect();
  return {
    clientX: event.clientX,
    clientY: event.clientY,
    x: event.clientX - frameRect.left,
    y: event.clientY - frameRect.top,
  };
}

function getActivePointerList() {
  return Array.from(cropState.activePointers.values());
}

function getPointerDistance(first, second) {
  return Math.hypot(second.x - first.x, second.y - first.y);
}

function getPointerCenter(first, second) {
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
  };
}

function startCropPinch() {
  const pointers = getActivePointerList();
  if (pointers.length < 2) return;

  const [first, second] = pointers;
  const center = getPointerCenter(first, second);
  cropState.pinching = true;
  cropState.dragging = false;
  cropState.pinchStartDistance = Math.max(getPointerDistance(first, second), 1);
  cropState.pinchStartZoom = cropState.zoom;
  cropState.pinchStartX = cropState.x;
  cropState.pinchStartY = cropState.y;
  cropState.pinchCenterX = center.x;
  cropState.pinchCenterY = center.y;
  avatarCropFrame.classList.remove("is-dragging");
}

function startCropDrag(event) {
  if (!cropState.image) return;

  event.preventDefault();
  cropState.activePointers.set(event.pointerId, getFramePoint(event));
  try {
    avatarCropFrame.setPointerCapture(event.pointerId);
  } catch {
    // Synthetic pointer events and a few older browsers may not support capture here.
  }

  if (cropState.activePointers.size >= 2) {
    startCropPinch();
    return;
  }

  cropState.dragging = true;
  cropState.startPointerX = event.clientX;
  cropState.startPointerY = event.clientY;
  cropState.startX = cropState.x;
  cropState.startY = cropState.y;
  avatarCropFrame.classList.add("is-dragging");
}

function moveCropDrag(event) {
  if (!cropState.image || !cropState.activePointers.has(event.pointerId)) return;

  cropState.activePointers.set(event.pointerId, getFramePoint(event));

  if (cropState.pinching && cropState.activePointers.size >= 2) {
    const [first, second] = getActivePointerList();
    const distance = Math.max(getPointerDistance(first, second), 1);
    const center = getPointerCenter(first, second);
    const nextZoom = cropState.pinchStartZoom * (distance / cropState.pinchStartDistance);
    cropState.x = cropState.pinchStartX + center.x - cropState.pinchCenterX;
    cropState.y = cropState.pinchStartY + center.y - cropState.pinchCenterY;
    setCropZoomAt(nextZoom, center.x, center.y);
    return;
  }

  if (!cropState.dragging) return;

  cropState.x = cropState.startX + event.clientX - cropState.startPointerX;
  cropState.y = cropState.startY + event.clientY - cropState.startPointerY;
  applyCropTransform();
}

function endCropDrag(event) {
  cropState.activePointers.delete(event.pointerId);

  if (avatarCropFrame.hasPointerCapture(event.pointerId)) {
    avatarCropFrame.releasePointerCapture(event.pointerId);
  }

  if (cropState.activePointers.size >= 2) {
    startCropPinch();
    return;
  }

  if (cropState.activePointers.size === 1) {
    const [remainingPointer] = getActivePointerList();
    cropState.pinching = false;
    cropState.dragging = true;
    cropState.startPointerX = remainingPointer.clientX;
    cropState.startPointerY = remainingPointer.clientY;
    cropState.startX = cropState.x;
    cropState.startY = cropState.y;
    avatarCropFrame.classList.add("is-dragging");
    return;
  }

  cropState.dragging = false;
  cropState.pinching = false;
  avatarCropFrame.classList.remove("is-dragging");
}

function handleCropWheel(event) {
  if (!cropState.image) return;

  event.preventDefault();
  const point = getFramePoint(event);
  const zoomDelta = event.deltaY > 0 ? -0.08 : 0.08;
  setCropZoomAt(cropState.zoom + zoomDelta, point.x, point.y);
}

function createCroppedAvatarUrl() {
  return new Promise((resolve) => {
    const cropCanvas = document.createElement("canvas");
    const cropCtx = cropCanvas.getContext("2d");
    const drawSize = getCropDrawSize();
    const ratio = AVATAR_CROP_OUTPUT_SIZE / cropState.cropSize;

    cropCanvas.width = AVATAR_CROP_OUTPUT_SIZE;
    cropCanvas.height = AVATAR_CROP_OUTPUT_SIZE;
    cropCtx.drawImage(
      cropState.image,
      cropState.x * ratio,
      cropState.y * ratio,
      drawSize.width * ratio,
      drawSize.height * ratio
    );
    cropCanvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : ""), "image/png");
  });
}

async function confirmAvatarCrop() {
  if (!cropState.image) return;

  avatarCropConfirm.disabled = true;
  const croppedUrl = await createCroppedAvatarUrl();
  if (!croppedUrl) {
    avatarCropConfirm.disabled = false;
    exportStatus.textContent = "头像裁剪失败，请重试。";
    return;
  }

  revokeUploadedUrl(uploadedAvatarUrl);
  uploadedAvatarUrl = croppedUrl;
  posterData.avatarImage = croppedUrl;
  avatarFileName.textContent = pendingAvatarFileName;
  clearPendingAvatar();
  closeAvatarCrop(true);
  updatePoster();
  avatarCropConfirm.disabled = false;
}

function cancelAvatarCrop() {
  clearPendingAvatar();
  closeAvatarCrop(true);
}

function selectBackgroundPreset(preset) {
  revokeUploadedUrl(uploadedBackgroundUrl);
  uploadedBackgroundUrl = "";
  backgroundUpload.value = "";
  posterData.backgroundImage = preset.src;
  posterData.backgroundPresetId = preset.id;
  backgroundFileName.textContent = preset.id === "bg-1" ? "使用默认背景" : preset.name;
  updatePoster();
}

function renderBackgroundPresets() {
  backgroundPresetGrid.innerHTML = "";
  BACKGROUND_PRESETS.forEach((preset) => {
    const button = document.createElement("button");
    button.className = "preset-option";
    button.type = "button";
    button.dataset.presetId = preset.id;
    button.setAttribute("aria-label", `选择${preset.name}`);
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = `
      <span class="preset-thumb" style="background-image: url('${preset.src}')"></span>
      <span class="preset-name">${preset.name}</span>
    `;
    button.addEventListener("click", () => selectBackgroundPreset(preset));
    backgroundPresetGrid.appendChild(button);
  });
}

function resetPoster() {
  revokeUploadedUrl(uploadedAvatarUrl);
  revokeUploadedUrl(uploadedBackgroundUrl);
  clearPendingAvatar();
  closeAvatarCrop(true);
  uploadedAvatarUrl = "";
  uploadedBackgroundUrl = "";
  posterData = { ...DEFAULT_POSTER_DATA };
  avatarUpload.value = "";
  backgroundUpload.value = "";
  avatarFileName.textContent = "使用默认头像";
  backgroundFileName.textContent = "使用默认背景";
  setFormValues(posterData);
  updatePoster();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

function drawCoverImage(image, x, y, width, height) {
  const sourceRatio = image.naturalWidth / image.naturalHeight;
  const targetRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = image.naturalWidth;
  let sh = image.naturalHeight;

  if (sourceRatio > targetRatio) {
    sw = image.naturalHeight * targetRatio;
    sx = (image.naturalWidth - sw) / 2;
  } else {
    sh = image.naturalWidth / targetRatio;
    sy = (image.naturalHeight - sh) / 2;
  }

  ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
}

function drawContainImage(image, x, y, width, height) {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawRoundRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function setCanvasText(size, color, weight = 400, letterSpacing = 0) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "PingFang SC", "Microsoft YaHei", Arial, sans-serif`;
  ctx.textBaseline = "top";
  ctx.letterSpacing = `${letterSpacing}px`;
}

function drawText(text, x, y, maxWidth) {
  if (typeof maxWidth === "number") {
    ctx.fillText(text || "", x, y, maxWidth);
  } else {
    ctx.fillText(text || "", x, y);
  }
}

function ellipsizeText(text, maxWidth) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (ctx.measureText(value).width <= maxWidth) return value;

  const ellipsis = "...";
  const chars = Array.from(value);
  let result = "";
  for (const char of chars) {
    const next = result + char;
    if (ctx.measureText(next + ellipsis).width > maxWidth) break;
    result = next;
  }
  return result ? result + ellipsis : ellipsis;
}

function drawEllipsisText(text, x, y, maxWidth) {
  drawText(ellipsizeText(text, maxWidth), x, y, maxWidth);
}

function drawPair(label, value, x, y, valueSize, valueMaxWidth, shouldEllipsize = true) {
  setCanvasText(20, "#f53197", 400, 0.31);
  drawText(label, x, y + (valueSize > 30 ? 10 : 3), 90);
  setCanvasText(valueSize, "#2b2b2b", 400, valueSize > 30 ? 1.89 : 1.23);
  if (shouldEllipsize) {
    drawEllipsisText(value, x + 68, y, valueMaxWidth);
  } else {
    drawText(value, x + 68, y, valueMaxWidth);
  }
}

function getPosterExportMetrics() {
  const poster = document.querySelector("#poster");
  const posterRect = poster.getBoundingClientRect();
  const scale = posterRect.width / 750 || 1;

  function rect(selector) {
    const node = document.querySelector(selector);
    const nodeRect = node.getBoundingClientRect();
    return {
      x: (nodeRect.left - posterRect.left) / scale,
      y: (nodeRect.top - posterRect.top) / scale,
      width: nodeRect.width / scale,
      height: nodeRect.height / scale,
    };
  }

  return {
    infoCard: rect(".info-card"),
    namePair: rect(".name-pair"),
    nicknamePair: rect(".nickname-pair"),
    department: rect(".department-pair"),
    hometownPair: rect(".basic-row .meta-pair:first-child"),
    schoolPair: rect(".basic-row .meta-pair:last-child"),
    hobbiesBlock: rect(".hobbies-block"),
    hobbiesText: rect("#posterHobbies"),
    descriptionBlock: rect(".description-block"),
    descriptionText: rect("#posterDescription"),
  };
}

function wrapLines(text, maxWidth, maxLines) {
  const chars = Array.from(String(text || "").replace(/\s+/g, " ").trim());
  const lines = [];
  let line = "";

  chars.forEach((char) => {
    const test = line + char;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = char;
    } else {
      line = test;
    }
  });

  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawParagraph(text, x, y, maxWidth, lineHeight, maxLines) {
  wrapLines(text, maxWidth, maxLines).forEach((line, index) => {
    drawText(line, x, y + index * lineHeight, maxWidth);
  });
}

/**
 * 将 canvas 导出异常转换成用户可理解的操作提示。
 */
function getCanvasExportErrorMessage(error) {
  if (error?.name === "SecurityError") {
    return "导出失败：当前通过 file:// 直接打开页面，本地图片会触发浏览器安全限制。请在项目目录运行 python3 -m http.server 5173，然后访问 http://localhost:5173/index.html 再生成。";
  }

  return "导出失败，请刷新页面后重试。";
}

/**
 * 将当前表单内容和图片资源绘制到 canvas，并导出为 PNG 海报。
 */
async function exportPoster() {
  downloadBtn.disabled = true;
  downloadBtn.textContent = "生成中...";
  exportStatus.textContent = "";

  try {
    const metrics = getPosterExportMetrics();
    const [bgColor, avatar, logo] = await Promise.all([
      loadImage(posterData.backgroundImage || ASSETS.bgDefault),
      loadImage(posterData.avatarImage || ASSETS.avatar),
      loadImage(ASSETS.logo),
    ]);

    ctx.clearRect(0, 0, 750, 1333);
    drawCoverImage(bgColor, 0, 0, 750, 1333);

    ctx.drawImage(logo, 48, 174, 154, 46);
    ctx.textAlign = "center";
    setCanvasText(12, "#ededed", 400, 1.92);
    drawText("New colleagues", 125, 234, 154);
    ctx.textAlign = "left";

    drawRoundRect(metrics.infoCard.x, metrics.infoCard.y, metrics.infoCard.width, metrics.infoCard.height, 20);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(375, 287, 150, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.fillRect(225, 137, 300, 300);
    drawCoverImage(avatar, 225, 137, 300, 300);
    ctx.restore();

    drawPair("姓名：", limitChars(posterData.name, 5) || "姓名", metrics.namePair.x, 514, 40, undefined, false);
    drawPair("昵称：", limitChars(posterData.nickname, 6) || "昵称", metrics.nicknamePair.x, 514, 40, 240, false);
    drawPair("部门：", posterData.department || "UED - 交互设计师", metrics.department.x, 613, 26, undefined, false);
    drawPair("籍贯：", posterData.hometown || "籍贯", metrics.hometownPair.x, 699, 26, 190);
    drawPair("学校：", posterData.school || "学校", metrics.schoolPair.x, 699, 26, 190);

    const hobbiesTitleX = metrics.hobbiesBlock.x;
    const hobbiesTextX = metrics.hobbiesText.x;
    const hobbiesTextWidth = metrics.hobbiesText.width;
    const descriptionTitleX = metrics.descriptionBlock.x;
    const descriptionTextX = metrics.descriptionText.x;
    const descriptionTextWidth = metrics.descriptionText.width;

    setCanvasText(20, "#f53197", 400, 0.16);
    drawText("你有什么爱好：", hobbiesTitleX, 786, metrics.hobbiesBlock.width);
    setCanvasText(25, "#2b2b2b", 400, 1.23);
    drawParagraph(posterData.hobbies || "填写你的兴趣爱好", hobbiesTextX, 828, hobbiesTextWidth, 40, 3);

    setCanvasText(20, "#f53197", 400, 0.08);
    drawText("简单描述下自己吧：", descriptionTitleX, 966, metrics.descriptionBlock.width);
    setCanvasText(25, "#2b2b2b", 400, 1.23);
    drawParagraph(posterData.description || "简单描述下自己吧", descriptionTextX, 1008, descriptionTextWidth, 40, 4);

    const link = document.createElement("a");
    const fileName = `新人介绍海报-${posterData.name || "未命名"}.png`;
    link.download = fileName;
    link.href = canvas.toDataURL("image/png");
    link.click();
    exportStatus.textContent = `已生成：${fileName}`;
  } catch (error) {
    console.error(error);
    exportStatus.textContent = getCanvasExportErrorMessage(error);
  } finally {
    downloadBtn.disabled = false;
    downloadBtn.textContent = "生成海报";
  }
}

form.addEventListener("input", syncFromForm);
avatarUpload.addEventListener("change", (event) => handleImageUpload(event, "avatar"));
backgroundUpload.addEventListener("change", (event) => handleImageUpload(event, "background"));
avatarCropScale.addEventListener("input", handleCropScaleChange);
avatarCropFrame.addEventListener("pointerdown", startCropDrag);
avatarCropFrame.addEventListener("pointermove", moveCropDrag);
avatarCropFrame.addEventListener("pointerup", endCropDrag);
avatarCropFrame.addEventListener("pointercancel", endCropDrag);
avatarCropFrame.addEventListener("wheel", handleCropWheel, { passive: false });
avatarCropCancel.addEventListener("click", cancelAvatarCrop);
avatarCropConfirm.addEventListener("click", confirmAvatarCrop);
resetBtn.addEventListener("click", resetPoster);
downloadBtn.addEventListener("click", exportPoster);
window.addEventListener("resize", () => {
  updateResponsiveScale();
  if (!avatarCropModal.hidden && cropState.image) {
    initializeCropState();
  }
});
window.addEventListener("load", updateResponsiveScale);

renderBackgroundPresets();
updateResponsiveScale();
resetPoster();
