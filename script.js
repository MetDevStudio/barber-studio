"use strict";

const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];

function setupNavigation() {
  const toggle = one(".toggle");
  const header = one(".header");
  const top = one(".to-top");
  const mobile = matchMedia("(max-width: 1000px)");
  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  const close = () => toggle.setAttribute("aria-expanded", "false");

  toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", String(!isOpen())));
  document.addEventListener("click", event => {
    if (!toggle.contains(event.target)) close();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && isOpen()) {
      close();
      toggle.focus();
    }
  });
  header.addEventListener("focusout", event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) close();
  });
  mobile.addEventListener("change", close);

  const updateTop = () => { top.hidden = window.scrollY < window.innerHeight * .85; };
  window.addEventListener("scroll", updateTop, { passive: true });
  updateTop();
  const bookingObserver = new IntersectionObserver(([entry]) => {
    top.classList.toggle("near-form", entry.isIntersecting);
  });
  bookingObserver.observe(one("#booking"));
}

function setupCover() {
  const cover = one(".hero");
  const slides = [one(".slide")];
  // Only request the secondary photographs when the visitor changes frames.
  for (const [file, alt] of [
    ["cut", "Стрижка ножницами крупным планом"],
    ["studio", "Рабочие места с зеркалами в студии"]
  ]) {
    const image = new Image();
    image.alt = alt;
    image.className = "slide";
    image.dataset.file = file;
    slides.push(image);
  }
  let index = 0;
  async function move(step) {
    index = (index + step + slides.length) % slides.length;
    const next = slides[index];
    if (!next.src) {
      const base = `./assets/images/${next.dataset.file}`;
      next.sizes = slides[0].sizes;
      next.srcset = `${base}-small.webp 1152w, ${base}.webp 1920w`;
      next.src = `${base}.webp`;
      next.setAttribute("aria-hidden", "true");
      one(".slides").append(next);
    }
    try {
      await next.decode();
    } catch {
      if (next === slides[index]) one("#slide-status").textContent = "Не удалось показать кадр";
      return;
    }
    if (next !== slides[index]) return;
    slides.forEach(image => {
      image.classList.toggle("active", image === next);
      image.setAttribute("aria-hidden", String(image !== next));
    });
    one("#current").textContent = String(index + 1).padStart(2, "0");
    one(".track").style.setProperty("--progress", `${100 * (index + 1) / slides.length}%`);
    one("#slide-status").textContent = `Кадр ${index + 1} из ${slides.length}. ${next.alt}`;
  }
  one(".prev", cover).addEventListener("click", () => move(-1));
  one(".next", cover).addEventListener("click", () => move(1));
}

function setupGallery() {
  const viewer = one("#viewer");
  const image = one("img", viewer);
  const links = all(".gallery a");
  let current = 0;
  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.alt = one("img", link).alt;
    image.src = link.href;
    one("p", viewer).textContent = `${current + 1} / ${links.length} — ${image.alt}`;
  }
  links.forEach((link, index) => {
    link.setAttribute("aria-haspopup", "dialog");
    link.insertAdjacentHTML("beforeend", '<svg aria-hidden="true"><use href="#expand"/></svg>');
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      show(index);
      viewer.showModal();
    });
  });
  one(".close", viewer).addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", event => {
    if (event.target === viewer) viewer.close();
  });
  one(".prev", viewer).addEventListener("click", () => show(current - 1));
  one(".next", viewer).addEventListener("click", () => show(current + 1));
  viewer.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") show(current - 1);
    if (event.key === "ArrowRight") show(current + 1);
  });
}

function setupBooking() {
  const form = one("#visit");
  const result = one(".result");
  const service = one("#service");
  const master = one("#master");
  const cost = one("#cost");
  const services = all("[data-service]");
  const masters = all("[data-master]");
  const groups = ["service", "master", "date", "time"];
  const format = (date, options) => date.toLocaleDateString("ru-RU", options);
  const selected = id => one(`#${id} input:checked`, form);
  const optionText = select => select.selectedOptions[0].textContent;

  function showForm() {
    result.hidden = true;
    form.hidden = false;
    one("#summary").textContent = "";
  }

  function updatePrice() {
    const row = services.find(link => link.dataset.service === service.value);
    cost.value = row ? `${one("b", row).textContent} · ${one("small", row).textContent.split(" · ").pop()}` : "";
  }

  function setError(id, message) {
    const field = one(`#${id}`);
    const control = field.matches("select") ? field : one("input", field);
    one(`#${id}-error`).textContent = message;
    control.setAttribute("aria-invalid", String(Boolean(message)));
    return control;
  }

  function bind(link, select, title, value) {
    select.add(new Option(title, value));
    link.addEventListener("click", () => {
      showForm();
      select.value = value;
      setError(select.id, "");
      updatePrice();
    });
  }
  services.forEach(link => bind(link, service, one("span", link).firstChild.textContent, link.dataset.service));
  masters.forEach(link => bind(link, master, one("h3", link.closest("article")).textContent, link.dataset.master));

  function addChoice(group, value, title, subtitle = "") {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = group;
    radio.value = value;
    radio.required = true;
    radio.setAttribute("aria-label", value);
    radio.setAttribute("aria-describedby", `${group}-error`);
    const text = document.createElement("span");
    if (subtitle) {
      const small = document.createElement("small");
      small.textContent = subtitle;
      text.append(small);
    }
    text.append(title);
    label.append(radio, text);
    one(`#${group}`).append(label);
  }

  // Local calendar days, including across month, year and daylight-saving boundaries.
  function fillDates() {
    const today = new Date();
    const months = new Set();
    one("#date").replaceChildren();
    for (let offset = 1; offset <= 7; offset++) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 12);
      const day = format(date, { weekday: "short" });
      const full = format(date, { day: "numeric", month: "long", weekday: "long" });
      months.add(format(date, { month: "long" }));
      addChoice("date", full, String(date.getDate()), day);
    }
    one("#month").textContent = [...months].join(" / ");
  }
  fillDates();
  for (const time of ["10:00", "11:30", "13:00", "15:00", "16:30", "18:00"]) {
    addChoice("time", time, time);
  }
  const messages = {
    service: "Выберите услугу",
    master: "Выберите мастера",
    date: "Отметьте день визита",
    time: "Укажите время"
  };
  form.addEventListener("change", event => {
    const id = event.target.id || event.target.name;
    setError(id, "");
    if (id === "service") updatePrice();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    let firstError;
    for (const id of groups) {
      const valid = one(`#${id}`).value || selected(id);
      const control = setError(id, valid ? "" : messages[id]);
      if (!valid && !firstError) firstError = control;
    }
    if (firstError) {
      firstError.focus();
      return;
    }
    one("#summary").textContent =
      `${optionText(service)} · ${cost.value}. Мастер: ${optionText(master)}. Дата: ${selected("date").value}, ${selected("time").value}.`;
    form.reset();
    form.hidden = true;
    result.hidden = false;
    one("h3", result).focus();
    one("#booking").scrollIntoView();
  });
  one("button", result).addEventListener("click", () => {
    showForm();
    fillDates();
    service.focus();
  });
  window.addEventListener("pagehide", () => {
    form.reset();
    showForm();
    groups.forEach(id => setError(id, ""));
  });
}

setupNavigation();
setupCover();
setupGallery();
setupBooking();
