/* Referencias a elementos del DOM */
const form = document.getElementById("contactForm");
const formTitle = document.getElementById("formTitle");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const tableBody = document.getElementById("contactTableBody");
const counterBadge = document.getElementById("counterBadge");
const themeToggle = document.getElementById("themeToggle");
const paisSelect = document.getElementById("pais");
const ciudadSelect = document.getElementById("ciudad");

/* Campos obligatorios del formulario */
const fieldIds = [
  "nombre",
  "apellido",
  "fechaNacimiento",
  "telefono",
  "correo",
  "empresa",
  "cargo",
  "direccion",
  "pais",
  "ciudad",
  "notas"
];

const COUNTRIES_API_URL = "https://countriesnow.space/api/v0.1/countries";

/*
  Fallback local para cuando la API no este disponible.
  Incluye un conjunto amplio de paises con ciudades frecuentes.
*/
const fallbackCountryCityMap = {
  "Argentina": ["Buenos Aires", "Cordoba", "Rosario", "Mendoza", "La Plata"],
  "Bolivia": ["La Paz", "Santa Cruz de la Sierra", "Cochabamba", "Sucre"],
  "Brasil": ["Sao Paulo", "Rio de Janeiro", "Brasilia", "Salvador", "Belo Horizonte"],
  "Chile": ["Santiago", "Valparaiso", "Concepcion", "Antofagasta"],
  "Colombia": ["Bogota", "Medellin", "Cali", "Barranquilla", "Cartagena"],
  "Costa Rica": ["San Jose", "Limon", "Alajuela", "Cartago"],
  "Ecuador": ["Quito", "Guayaquil", "Cuenca", "Ambato"],
  "El Salvador": ["San Salvador", "Santa Ana", "San Miguel"],
  "Espana": ["Madrid", "Barcelona", "Valencia", "Sevilla", "Bilbao"],
  "Estados Unidos": ["New York", "Los Angeles", "Chicago", "Houston", "Miami"],
  "Guatemala": ["Ciudad de Guatemala", "Quetzaltenango", "Escuintla"],
  "Honduras": ["Tegucigalpa", "San Pedro Sula", "La Ceiba"],
  "Mexico": ["Ciudad de Mexico", "Guadalajara", "Monterrey", "Puebla", "Tijuana"],
  "Nicaragua": ["Managua", "Leon", "Granada", "Masaya"],
  "Panama": ["Ciudad de Panama", "Colon", "David"],
  "Paraguay": ["Asuncion", "Ciudad del Este", "Encarnacion"],
  "Peru": ["Lima", "Arequipa", "Cusco", "Trujillo", "Piura"],
  "Republica Dominicana": ["Santo Domingo", "Santiago de los Caballeros", "La Romana"],
  "Uruguay": ["Montevideo", "Punta del Este", "Salto"],
  "Venezuela": ["Caracas", "Maracaibo", "Valencia", "Barquisimeto"]
};

let contacts = [];
let editingId = null;
let countryCityMap = {};

/* Inicializa tema, catalogo pais/ciudad y eventos */
async function init() {
  loadTheme();
  await loadCountryCityData();
  renderCountryOptions();
  resetCityOptions();
  renderTable();
  bindEvents();
}

/* Conecta listeners principales de UI */
function bindEvents() {
  form.addEventListener("submit", handleFormSubmit);
  cancelEditBtn.addEventListener("click", resetForm);
  themeToggle.addEventListener("click", toggleTheme);

  /* Cuando cambia pais, se reconstruye la lista de ciudades */
  paisSelect.addEventListener("change", () => {
    populateCityOptions(paisSelect.value);
  });
}

/* Descarga catalogo global de paises/ciudades y aplica fallback si falla */
async function loadCountryCityData() {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(COUNTRIES_API_URL, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error("No se pudo obtener catalogo remoto");
    }

    const payload = await response.json();
    const normalized = normalizeCountryCityData(payload.data || []);

    if (!Object.keys(normalized).length) {
      throw new Error("Catalogo remoto vacio");
    }

    countryCityMap = normalized;
  } catch (_error) {
    countryCityMap = normalizeCountryCityData(
      Object.entries(fallbackCountryCityMap).map(([country, cities]) => ({ country, cities }))
    );
  }
}

/* Normaliza y ordena el catalogo para uso consistente en selects */
function normalizeCountryCityData(rows) {
  const map = {};

  for (const row of rows) {
    const country = (row.country || "").trim();
    const cities = Array.isArray(row.cities) ? row.cities : [];
    if (!country) continue;

    const uniqueCities = [...new Set(
      cities
        .map((city) => String(city).trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "es"));

    map[country] = uniqueCities;
  }

  return map;
}

/* Renderiza lista de paises disponibles */
function renderCountryOptions() {
  const countries = Object.keys(countryCityMap).sort((a, b) => a.localeCompare(b, "es"));
  const optionsHtml = countries.map((country) => `<option value="${escapeHtml(country)}">${escapeHtml(country)}</option>`).join("");

  paisSelect.innerHTML = `<option value="">Selecciona un pais</option>${optionsHtml}`;
}

/* Estado base de ciudad cuando no hay pais elegido */
function resetCityOptions() {
  ciudadSelect.innerHTML = '<option value="">Selecciona un pais primero</option>';
  ciudadSelect.disabled = true;
}

/* Carga ciudades del pais elegido y conserva seleccion si aplica */
function populateCityOptions(country, selectedCity = "") {
  const cities = countryCityMap[country] || [];

  if (!country) {
    resetCityOptions();
    return;
  }

  if (!cities.length) {
    ciudadSelect.innerHTML = '<option value="">No hay ciudades disponibles</option>';
    ciudadSelect.disabled = true;
    return;
  }

  const optionsHtml = cities.map((city) => `<option value="${escapeHtml(city)}">${escapeHtml(city)}</option>`).join("");
  ciudadSelect.innerHTML = `<option value="">Selecciona una ciudad</option>${optionsHtml}`;
  ciudadSelect.disabled = false;

  if (selectedCity) {
    const existing = cities.includes(selectedCity);
    if (!existing) {
      ciudadSelect.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(selectedCity)}">${escapeHtml(selectedCity)}</option>`);
    }
    ciudadSelect.value = selectedCity;
  }
}

/* Guarda o actualiza contacto */
function handleFormSubmit(event) {
  event.preventDefault();

  const contact = getContactFromForm();
  if (!contact) return;

  if (editingId) {
    updateContact(editingId, contact);
  } else {
    createContact(contact);
  }

  renderTable();
  resetForm();
}

/* Lee formulario y valida campos obligatorios */
function getContactFromForm() {
  const contact = {};

  for (const id of fieldIds) {
    const value = document.getElementById(id).value.trim();
    if (!value) {
      alert("Completa todos los 11 campos obligatorios.");
      return null;
    }
    contact[id] = value;
  }

  if (ciudadSelect.disabled) {
    alert("Selecciona un pais valido para habilitar ciudades.");
    return null;
  }

  return contact;
}

/* Crea nuevo contacto */
function createContact(contact) {
  contacts.push({
    id: crypto.randomUUID(),
    ...contact
  });
}

/* Actualiza contacto existente */
function updateContact(id, newData) {
  contacts = contacts.map((c) => (c.id === id ? { ...c, ...newData } : c));
}

/* Elimina contacto */
function deleteContact(id) {
  contacts = contacts.filter((c) => c.id !== id);
  renderTable();

  if (editingId === id) {
    resetForm();
  }
}

/* Permite editar contacto cargando pais/ciudad de forma dependiente */
function startEdit(id) {
  const contact = contacts.find((c) => c.id === id);
  if (!contact) return;

  editingId = id;

  /* Campos normales */
  for (const key of fieldIds) {
    if (key === "pais" || key === "ciudad") continue;
    document.getElementById(key).value = contact[key];
  }

  /* Si el contacto tenia valores fuera del catalogo, se agregan para no romper edicion */
  ensureCountryAndCityInCatalog(contact.pais, contact.ciudad);

  paisSelect.value = contact.pais;
  populateCityOptions(contact.pais, contact.ciudad);

  formTitle.textContent = "Modificar contacto";
  cancelEditBtn.hidden = false;
}

/* Asegura que pais/ciudad existentes puedan editarse aunque no vengan del endpoint */
function ensureCountryAndCityInCatalog(country, city) {
  if (!country) return;

  if (!countryCityMap[country]) {
    countryCityMap[country] = city ? [city] : [];
    renderCountryOptions();
    return;
  }

  if (city && !countryCityMap[country].includes(city)) {
    countryCityMap[country].push(city);
    countryCityMap[country].sort((a, b) => a.localeCompare(b, "es"));
  }
}

/* Sale de modo edicion */
function resetFormMode() {
  editingId = null;
  formTitle.textContent = "Registrar contacto";
  cancelEditBtn.hidden = true;
}

/* Limpia formulario y estados dependientes */
function resetForm() {
  form.reset();
  resetFormMode();
  resetCityOptions();
}

/* Render de tabla */
function renderTable() {
  if (!contacts.length) {
    tableBody.innerHTML = '<tr><td colspan="6" class="empty-row">No hay contactos registrados.</td></tr>';
    updateCounter();
    return;
  }

  tableBody.innerHTML = contacts.map((contact) => `
    <tr>
      <td>${escapeHtml(contact.nombre)} ${escapeHtml(contact.apellido)}</td>
      <td>${escapeHtml(contact.telefono)}</td>
      <td>${escapeHtml(contact.correo)}</td>
      <td>${escapeHtml(contact.empresa)}</td>
      <td>${escapeHtml(contact.ciudad)}</td>
      <td>
        <div class="table-actions">
          <button class="action-btn edit-btn" data-action="edit" data-id="${contact.id}">Editar</button>
          <button class="action-btn delete-btn" data-action="delete" data-id="${contact.id}">Eliminar</button>
        </div>
      </td>
    </tr>
  `).join("");

  updateCounter();
}

/* Contador visual */
function updateCounter() {
  const total = contacts.length;
  counterBadge.textContent = `${total} contacto${total === 1 ? "" : "s"}`;
}

/* Escapa HTML para render seguro */
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* Tema claro/oscuro */
function toggleTheme() {
  const isDark = document.body.classList.toggle("dark");
  localStorage.setItem("agenda-theme", isDark ? "dark" : "light");
  themeToggle.textContent = isDark ? "Modo claro" : "Modo oscuro";
}

/* Carga tema guardado */
function loadTheme() {
  const saved = localStorage.getItem("agenda-theme");
  const shouldUseDark = saved === "dark";
  document.body.classList.toggle("dark", shouldUseDark);
  themeToggle.textContent = shouldUseDark ? "Modo claro" : "Modo oscuro";
}

/* Acciones de la tabla */
tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  if (action === "edit") startEdit(id);

  if (action === "delete") {
    const confirmed = confirm("Seguro que deseas eliminar este contacto?");
    if (confirmed) deleteContact(id);
  }
});

init();
