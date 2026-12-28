'use strict';

const $ = id => document.getElementById(id);
const layouts = [
    {
        id: "duo",
        name: "Dúo",
        count: 2,
        columns: 1,
        price: 2,
        w: 720,
        photoW: 600,
        photoH: 450
    },
    {
        id: "classic",
        name: "Clásica",
        count: 3,
        columns: 1,
        price: 3,
        w: 720,
        photoW: 600,
        photoH: 450
    },
    {
        id: "long",
        name: "Larga",
        count: 4,
        columns: 1,
        price: 4,
        w: 720,
        photoW: 600,
        photoH: 450
    },
    {
        id: "grid",
        name: "Cuadrícula",
        count: 4,
        columns: 2,
        price: 4,
        w: 1168,
        photoW: 510,
        photoH: 510
    }
];
const swatches = ["#fff8ec", "#f3c9d7", "#dfd0f4", "#cce3d4", "#ffcd85", "#282229"];
const filters = [
    ["original", "none"],
    ["b&n", "grayscale(1)"],
    ["álbum viejo", "sepia(.55) contrast(.87) saturate(.85)"],
    ["soft focus", "brightness(1.07) contrast(.88) saturate(.8)"]
];
const decorations = [
    ["ninguna", "none"],
    ["♡ corazones", "hearts"],
    ["✦ estrellas", "stars"],
    ["✳ flores", "flowers"]
];

const state = {
    layoutId: "classic",
    photos: Array(4).fill(null),
    border: swatches[0],
    filter: "none",
    decor: "none",
    caption: "",
    withDate: true,
    selected: -1,
    coins: 0,
    paid: false,
    checkoutActive: false
};
const canvas = $("preview"), ctx = canvas.getContext("2d");
const layout = () => layouts.find(x => x.id === state.layoutId);
const photoCount = () => state.photos.slice(0, layout().count).filter(Boolean).length;
const allReady = () => photoCount() === layout().count;
let pendingSlot = null, dragIndex = null, loadQueue = Promise.resolve();

function changed() {
    state.paid = false;
    state.coins = 0;
    render();
}

function makeControls() {
    $("layouts").innerHTML = layouts.map(l => `<button class="layout-btn" data-layout="${l.id}" aria-pressed="false"><span class="layout-icon ${l.id === "grid" ? "grid" : l.id === "duo" ? "duo" : ""}">${Array(l.count).fill("<span></span>").join("")}</span>${l.name}</button>`).join("");
    $("swatches").innerHTML = swatches.map((c, i) => `<button class="swatch" data-color="${c}" aria-label="${["Marfil", "Rosa", "Lavanda", "Menta", "Melocotón", "Negro"][i]}" aria-pressed="false" style="background:${c};--check:${i === 5 ? "#fff" : "#4f3934"}"></button>`).join("") + '<label class="color-control" title="Color personalizado">+<input id="customColor" type="color" value="#fff8ec" aria-label="Elegir color personalizado"></label>';
    $("filters").innerHTML = filters.map(([n, v]) => `<button class="pill" data-filter="${v}" aria-pressed="false">${n}</button>`).join("");
    $("decorations").innerHTML = decorations.map(([n, v]) => `<button class="pill" data-decor="${v}" aria-pressed="false">${n}</button>`).join("");
    $("layouts").addEventListener("click", e => {
        const b = e.target.closest("[data-layout]");
        if (!b || b.dataset.layout === state.layoutId) {
            return;
        }
        state.layoutId = b.dataset.layout;
        state.selected = -1;
        changed();
    });
    $("swatches").addEventListener("click", e => {
        const b = e.target.closest("[data-color]");
        if (b) {
            state.border = b.dataset.color;
            $("customColor").value = state.border;
            changed();
        }
    });
    $("customColor").addEventListener("input", e => {
        state.border = e.target.value.toLowerCase();
        changed();
    });
    $("filters").addEventListener("click", e => {
        const b = e.target.closest("[data-filter]");
        if (b) {
            state.filter = b.dataset.filter;
            changed();
        }
    });
    $("decorations").addEventListener("click", e => {
        const b = e.target.closest("[data-decor]");
        if (b) {
            state.decor = b.dataset.decor;
            changed();
        }
    });
}

function updateControlButtons() {
    document.querySelectorAll("[data-layout]").forEach(b => setActive(b, b.dataset.layout === state.layoutId));
    document.querySelectorAll("[data-color]").forEach(b => setActive(b, b.dataset.color === state.border));
    document.querySelectorAll("[data-filter]").forEach(b => setActive(b, b.dataset.filter === state.filter));
    document.querySelectorAll("[data-decor]").forEach(b => setActive(b, b.dataset.decor === state.decor));
    $("charCount").textContent = state.caption.length + "/28";
}

function setActive(el, active) {
    el.classList.toggle("active", active);
    el.setAttribute("aria-pressed", active ? "true" : "false");
}

function renderSlots() {
    const l = layout(), slots = $("slots");
    slots.style.setProperty("--count", l.count);
    slots.innerHTML = "";
    for (let i = 0; i < l.count; i++) {
        const p = state.photos[i], el = document.createElement("div");
        el.className = "slot" + (p ? " filled" : "") + (state.selected === i ? " selected" : "");
        el.dataset.index = i;
        if (p) {
            const im = new Image();
            im.src = p.url;
            im.alt = "Foto " + (i + 1);
            im.style.filter = state.filter;
            im.style.transform = `scale(${p.zoom}) rotate(${p.rotation}deg)`;
            el.append(im);
            const select = document.createElement("button");
            select.className = "slot-camera";
            select.type = "button";
            select.setAttribute("aria-label", "Ajustar foto " + (i + 1));
            select.addEventListener("click", () => {
                state.selected = i;
                render();
            });
            el.append(select);
            const num = document.createElement("span");
            num.className = "slot-num";
            num.textContent = i + 1;
            el.append(num);
            const del = document.createElement("button");
            del.className = "slot-delete";
            del.textContent = "×";
            del.title = "Quitar foto";
            del.setAttribute("aria-label", "Quitar foto " + (i + 1));
            del.addEventListener("click", e => {
                e.stopPropagation();
                state.photos[i] = null;
                if (state.selected === i) {
                    state.selected = -1;
                }
                changed();
            });
            el.append(del);
            el.draggable = true;
            el.addEventListener("dragstart", e => {
                dragIndex = i;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(i));
            });
            el.addEventListener("dragend", () => {
                dragIndex = null;
                document.querySelectorAll(".drop-target").forEach(n => n.classList.remove("drop-target"));
            });
        } else {
            const placeholder = document.createElement("button");
            placeholder.className = "slot-camera";
            placeholder.setAttribute("aria-label", "Subir foto " + (i + 1));
            placeholder.innerHTML = `<span class="slot-placeholder"><span>+</span>Foto ${i + 1}</span>`;
            placeholder.addEventListener("click", () => chooseFiles(i));
            el.append(placeholder);
        }
        el.addEventListener("dragover", e => {
            e.preventDefault();
            el.classList.add("drop-target");
        });
        el.addEventListener("dragleave", () => el.classList.remove("drop-target"));
        el.addEventListener("drop", e => {
            e.preventDefault();
            e.stopPropagation();
            el.classList.remove("drop-target");
            if (e.dataTransfer.files.length) {
                queueFiles(e.dataTransfer.files, i);
            } else if (dragIndex !== null && dragIndex !== i) {
                swap(dragIndex, i);
            }
        });
        slots.append(el);
    }
    const p = state.photos[state.selected], edit = $("slotEdit");
    edit.classList.toggle("show", state.selected >= 0 && state.selected < l.count && !!p);
    if (p) {
        $("editLabel").textContent = "Foto " + (state.selected + 1);
        $("zoom").value = p.zoom;
        $("cropX").value = p.x ?? 0;
        $("cropY").value = p.y ?? 0;
        $("moveLeft").disabled = state.selected === 0;
        $("moveRight").disabled = state.selected === l.count - 1;
    }
}

function chooseFiles(slot = null) {
    pendingSlot = slot;
    $("fileInput").multiple = slot === null;
    $("fileInput").click();
}

function note(msg, error = false) {
    $("slotNote").textContent = msg;
    $("slotNote").setAttribute("role", error ? "alert" : "status");
}

function swap(from, to) {
    [state.photos[from], state.photos[to]] = [state.photos[to], state.photos[from]];
    state.selected = to;
    changed();
}

function queueFiles(files, slot = null) {
    const copy = Array.from(files);
    loadQueue = loadQueue.then(() => addFiles(copy, slot)).catch(() => note("No pudimos cargar las fotografías. Prueba con otro archivo.", true));
}

function readPhoto(file) {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|avif|bmp|heic|heif|svg)$/i.test(file.name)) {
            return reject(new Error("Formato incompatible"));
        }
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.onload = () => {
            try {
                // Normalize to a local canvas, respecting EXIF orientation as decoded by the browser.
                const max = 2400, ratio = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight)), c = document.createElement("canvas");
                c.width = Math.max(1, Math.round(image.naturalWidth * ratio));
                c.height = Math.max(1, Math.round(image.naturalHeight * ratio));
                c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                const data = c.toDataURL("image/png"), img = new Image();
                img.onload = () => resolve({
                    img, url: data, zoom: 1, rotation: 0, name: file.name, x: 0, y: 0
                });
                img.onerror = reject;
                img.src = data;
            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
            }
        };
        image.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("No se pudo leer"));
        };
        image.src = url;
    });
}

async function addFiles(list, slot) {
    if (!list.length) {
        return;
    }
    let added = 0, failed = 0, remaining = 0;
    const max = layout().count;
    note("Cargando fotografías…");
    for (let j = 0; j < list.length; j++) {
        const index = slot !== null && j === 0 ? slot : state.photos.slice(0, max).findIndex(v => !v);
        if (index < 0 || index >= max) {
            remaining++;
            continue;
        }
        try {
            state.photos[index] = await readPhoto(list[j]);
            state.selected = index;
            added++;
        } catch {
            failed++;
        }
    }
    if (added) {
        changed();
    }
    if (failed || remaining) {
        note([failed ? `${failed} archivo(s) incompatible(s) o dañados.` : "", remaining ? `${remaining} foto(s) no agregadas: no hay espacios libres.` : ""].filter(Boolean).join(" "), true);
    } else {
        note("Selecciona una foto para ajustar el zoom, girarla o cambiar su posición.");
    }
}

function inkColor(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (.299 * r + .587 * g + .114 * b) > 148 ? "#523b42" : "#fce8e6";
}

function mix(hex, other, t) {
    const a = parseInt(hex.slice(1), 16), b = parseInt(other.slice(1), 16), c = i => Math.round(((a >> i) & 255) * (1 - t) + ((b >> i) & 255) * t);
    return `rgb(${c(16)},${c(8)},${c(0)})`;
}

function roundedRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
}

function photoFrame(x, y, w, h, p, idx) {
    ctx.save();
    roundedRect(ctx, x, y, w, h, 4);
    ctx.clip();
    if (p) {
        ctx.fillStyle = "#f4ebe2";
        ctx.fillRect(x, y, w, h);
        const swapped = p.rotation % 180 !== 0, iw = swapped ? p.img.naturalHeight : p.img.naturalWidth, ih = swapped ? p.img.naturalWidth : p.img.naturalHeight, scale = Math.max(w / iw, h / ih) * p.zoom;
        ctx.translate(x + w / 2 + Math.max(0, iw * scale - w) / 2 * (p.x ?? 0), y + h / 2 + Math.max(0, ih * scale - h) / 2 * (p.y ?? 0));
        ctx.rotate(p.rotation * Math.PI / 180);
        ctx.filter = state.filter;
        ctx.drawImage(p.img, -p.img.naturalWidth * scale / 2, -p.img.naturalHeight * scale / 2, p.img.naturalWidth * scale, p.img.naturalHeight * scale);
        ctx.filter = "none";
    } else {
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, mix(state.border, "#796476", .54));
        g.addColorStop(1, mix(state.border, "#443340", .68));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "#ffffff36";
        ctx.lineWidth = 2;
        for (let n = -h; n < w; n += 32) {
            ctx.beginPath();
            ctx.moveTo(x + n, y);
            ctx.lineTo(x + n + h, y + h);
            ctx.stroke();
        }
        const size = Math.min(w, h) * .17, cx = x + w / 2, cy = y + h / 2 - 12;
        ctx.strokeStyle = "#ffffffae";
        ctx.lineWidth = 4;
        roundedRect(ctx, cx - size * .62, cy - size * .47, size * 1.24, size * .94, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, size * .23, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - size * .30, cy - size * .47);
        ctx.lineTo(cx - size * .15, cy - size * .67);
        ctx.lineTo(cx + size * .16, cy - size * .67);
        ctx.lineTo(cx + size * .30, cy - size * .47);
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.font = "500 24px monospace";
        ctx.fillStyle = "#ffffffc7";
        ctx.fillText("FOTO " + (idx + 1), cx, cy + size * .95);
    }
    ctx.restore();
}

function heart(x, y, s, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, s * .3);
    ctx.bezierCurveTo(-s * .65, -s * .07, -s * .37, -s * .69, 0, -s * .25);
    ctx.bezierCurveTo(s * .37, -s * .69, s * .65, -s * .07, 0, s * .3);
    ctx.fill();
    ctx.restore();
}

function star(x, y, s, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 === 0 ? s : s * .28;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function flower(x, y, s, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * s * .45, Math.sin(a) * s * .45, s * .35, s * .19, a, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = state.border;
    ctx.beginPath();
    ctx.arc(0, 0, s * .18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawDecor(w, h, margin) {
    if (state.decor === "none") {
        return;
    }
    const ink = inkColor(state.border), fn = state.decor === "hearts" ? heart : state.decor === "stars" ? star : flower;
    for (let x = margin * .5, i = 0; x < w; x += w / 7, i++) {
        fn(x, margin * .48, 20 + (i % 2) * 5, ink);
        fn(w - x, h - margin * .48, 21 - (i % 2) * 4, ink);
    }
    for (let y = margin + 87, i = 0; y < h - margin - 65; y += 190, i++) {
        fn(margin * .5, y, 16 + (i % 2) * 4, ink);
        fn(w - margin * .5, y + 24, 15 + (i % 2) * 4, ink);
    }
}

function drawCanvas() {
    const l = layout(), margin = 60, gap = 28, rows = Math.ceil(l.count / l.columns), footer = state.caption || state.withDate ? 140 : 70;
    const w = l.w, h = margin + rows * l.photoH + (rows - 1) * gap + footer;
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = state.border;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < l.count; i++) {
        const column = i % l.columns, row = Math.floor(i / l.columns);
        photoFrame(margin + column * (l.photoW + gap), margin + row * (l.photoH + gap), l.photoW, l.photoH, state.photos[i], i);
    }
    drawDecor(w, h, margin);
    const ink = inkColor(state.border);
    ctx.textAlign = "center";
    ctx.fillStyle = ink;
    const y = h - footer;
    if (state.caption) {
        let size = 37;
        ctx.font = `italic 700 ${size}px Georgia,serif`;
        while (ctx.measureText(state.caption).width > w - 150 && size > 18) {
            size--;
            ctx.font = `italic 700 ${size}px Georgia,serif`;
        }
        ctx.fillText(state.caption, w / 2, y + 67);
    }
    if (state.withDate) {
        const d = new Date().toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" }).replaceAll("/", " · ").replaceAll("-", " · ");
        ctx.font = "600 23px Arial,sans-serif";
        ctx.fillText(d, w / 2, y + (state.caption ? 105 : 83));
    }
    if (!state.caption && !state.withDate) {
        // A deliberately blank footer is kept to emulate real photobooth paper.
    }
    canvas.style.aspectRatio = w + "/" + h;
    $("printDims").textContent = `${w} × ${h} PX`;
}

function render() {
    const l = layout(), ready = allReady();
    updateControlButtons();
    renderSlots();
    drawCanvas();
    $("countLabel").textContent = photoCount() + " de " + l.count;
    $("layoutLabel").textContent = l.count + " fotos";
    $("price").innerHTML = l.price + " <small>fichas</small>";
    $("checkoutBtn").disabled = !ready;
    $("payButtonText").textContent = state.paid ? "↓ Guardar mi tira" : "Imprimir mi tira";
    $("statusText").textContent = state.paid ? "IMPRESIÓN COMPLETADA" : ready ? "LISTA PARA IMPRIMIR" : `FALTAN ${l.count - photoCount()} FOTO(S)`;
    $("statusDot").classList.toggle("ready", ready);
    const n = photoCount();
    const messages = state.paid ? ["¡listo! ♡", "guarda tu tirita antes de irte. no tengo cajón de objetos perdidos.", "impresión terminada!"] : ready ? ["qué bonitas te quedaron!", "si ya están como quieres, ven a la ranura de las fichas.", "lista para imprimir"] : n ? ["recibido! ♡", `me ${l.count - n === 1 ? "falta una foto" : "faltan " + (l.count - n) + " fotos"}. puedes ir decorando mientras tanto.`, "recibiendo fotografías..."] : ["hola, soy flash! ♡", "una cabina que vive en internet. no tengo cámara, pero si me das tus fotos te las devuelvo en una tirita.", "esperando compañía..."];
    const msg = $("boothMessage"), key = messages.join("|");
    if (msg.dataset.key !== key) {
        const b = document.createElement("b");
        b.textContent = messages[0];
        msg.replaceChildren(b, document.createTextNode(" " + messages[1]));
        msg.dataset.key = key;
    }
    $("boothState").textContent = messages[2];
    $("step1").className = "step " + (ready ? "done" : "active");
    $("step2").className = "step " + (ready && !state.paid ? "active" : state.paid ? "done" : "");
    $("step3").className = "step " + (state.paid ? "done" : "");
}

function download() {
    if (!state.paid || !allReady()) {
        return;
    }
    canvas.toBlob(blob => {
        if (!blob) {
            note("No pudimos crear el archivo. Inténtalo de nuevo.", true);
            return;
        }
        const link = document.createElement("a");
        link.download = "flash-photobooth-" + new Date().toISOString().slice(0, 10) + ".png";
        const url = URL.createObjectURL(blob);
        link.href = url;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
    }, "image/png");
}

function updateCoins() {
    const l = layout();
    $("coinMessage").textContent = state.coins + " de " + l.price + " fichas";
    $("coinTrack").innerHTML = Array.from({ length: l.price }, (_, i) => `<span class="${i < state.coins ? "paid" : ""}">${i < state.coins ? "✦" : "·"}</span>`).join("");
    $("insertCoin").disabled = state.coins >= l.price;
    $("printNow").disabled = state.coins < l.price;
    $("insertCoin").textContent = state.coins >= l.price ? "Fichas completas" : "Insertar ficha";
}

function openCheckout() {
    if (!allReady()) {
        return;
    }
    if (state.paid) {
        download();
        return;
    }
    state.coins = 0;
    state.checkoutActive = true;
    $("modalTitle").textContent = "flash!_coin_slot.exe";
    $("orderSummary").textContent = layout().name + " · " + layout().count + " fotos";
    $("orderPrice").textContent = layout().price + " fichas";
    $("paymentScreen").style.display = "block";
    $("successScreen").style.display = "none";
    updateCoins();
    $("checkout").showModal();
}

function closeCheckout() {
    $("checkout").close();
}

makeControls();
$("uploadBtn").addEventListener("click", () => chooseFiles());
$("fileInput").addEventListener("change", e => {
    queueFiles(e.target.files, pendingSlot);
    e.target.value = "";
    pendingSlot = null;
});
const drop = $("dropZone");
["dragenter", "dragover"].forEach(n => drop.addEventListener(n, e => {
    e.preventDefault();
    drop.classList.add("dragover");
}));
["dragleave", "drop"].forEach(n => drop.addEventListener(n, e => {
    e.preventDefault();
    drop.classList.remove("dragover");
}));
drop.addEventListener("drop", e => {
    if (e.dataTransfer.files.length) {
        queueFiles(e.dataTransfer.files);
    }
});

$("caption").addEventListener("input", e => {
    state.caption = e.target.value;
    changed();
});

$("dateToggle").addEventListener("change", e => {
    state.withDate = e.target.checked;
    changed();
});

$("resetDesign").addEventListener("click", () => {
    Object.assign(state, {
        border: swatches[0], filter: "none", decor: "none", caption: "", withDate: true
    });
    $("caption").value = "";
    $("dateToggle").checked = true;
    $("customColor").value = state.border;
    changed();
});

$("zoom").addEventListener("input", e => {
    const p = state.photos[state.selected];
    if (!p) {
        return;
    }
    p.zoom = Number(e.target.value);
    changed();
});

$("cropX").addEventListener("input", e => {
    const p = state.photos[state.selected];
    if (!p) {
        return;
    }
    p.x = Number(e.target.value);
    changed();
});

$("cropY").addEventListener("input", e => {
    const p = state.photos[state.selected];
    if (!p) {
        return;
    }
    p.y = Number(e.target.value);
    changed();
});

$("replacePhoto").addEventListener("click", () => {
    if (state.selected >= 0) {
        chooseFiles(state.selected);
    }
});

$("rotate").addEventListener("click", () => {
    const p = state.photos[state.selected];
    if (!p) {
        return;
    }
    p.rotation = (p.rotation + 90) % 360;
    p.x = 0;
    p.y = 0;
    changed();
});

$("moveLeft").addEventListener("click", () => {
    if (state.selected > 0) {
        swap(state.selected, state.selected - 1);
    }
});

$("moveRight").addEventListener("click", () => {
    if (state.selected < layout().count - 1) {
        swap(state.selected, state.selected + 1);
    }
});

$("checkoutBtn").addEventListener("click", openCheckout);
$("closeCheckout").addEventListener("click", closeCheckout);
$("cancelPay").addEventListener("click", closeCheckout);
$("backToEditor").addEventListener("click", closeCheckout);
$("checkout").addEventListener("close", () => {
    state.checkoutActive = false;
    if (!state.paid) {
        state.coins = 0;
    }
});

$("checkout").addEventListener("click", e => {
    if (e.target === $("checkout")) {
        const r = $("checkout").getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
            closeCheckout();
        }
    }
});

$("insertCoin").addEventListener("click", () => {
    if (state.coins < layout().price) {
        state.coins++;
        updateCoins();
    }
});

$("printNow").addEventListener("click", () => {
    if (state.coins < layout().price || !allReady()) {
        return;
    }
    state.paid = true;
    render();
    canvas.classList.remove("printing");
    void canvas.offsetWidth;
    canvas.classList.add("printing");
    $("modalTitle").textContent = "flash!_print_complete.exe";
    $("paymentScreen").style.display = "none";
    $("successScreen").style.display = "block";
});

$("downloadPrint").addEventListener("click", download);

render();
