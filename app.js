import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://mptfffjhyliwtnroqkrn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_YBlZ0UwTOyEuwZIOoWRAhA_zPvlfuOl";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);

let currentUser = null;
let products = [];
let currentPhotoUrl = "";
let selectedCategory = "Todos";
let fiadoCustomers = [];
let fiadoEntries = [];
let adminUsers = [];
let isOwner = false;
let currentView = "catalogView";

function message(id, text, error = false) {
  const element = $(id);
  if (!element) return;
  element.textContent = text;
  element.style.color = error ? "#c0392b" : "";
}

function money(value) {
  return Number(value || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN"
  });
}

function showElement(id, visible) {
  const element = $(id);
  if (element) element.classList.toggle("hidden", !visible);
}

function closeMenu() {
  showElement("sideMenu", false);
  showElement("menuOverlay", false);
}

function showView(view) {
  currentView = view;

  ["catalogView", "fiadoView", "settingsView", "adminView"].forEach(id => {
    showElement(id, id === view);
  });

  showElement("productFormPanel", false);
  showElement("addCustomerPanel", false);
  closeMenu();

  const addButton = $("addProductBtn");

  if (addButton) {
    if (view === "catalogView") {
      addButton.textContent = "+ Nuevo producto";
      addButton.classList.remove("hidden");
    } else if (view === "fiadoView") {
      addButton.textContent = "+ Nuevo cliente";
      addButton.classList.remove("hidden");
    } else {
      addButton.classList.add("hidden");
    }
  }

  if (view === "catalogView") renderProducts();
  if (view === "fiadoView") loadFiado();
  if (view === "adminView" && isOwner) loadAdminUsers();
}

function resetForm() {
  $("productForm")?.reset();
  if ($("productId")) $("productId").value = "";
  currentPhotoUrl = "";
  if ($("preview")) {
    $("preview").src = "";
    $("preview").classList.add("hidden");
  }
  message("formMsg", "");
}

function openProductForm() {
  showView("catalogView");
  resetForm();
  showElement("productFormPanel", true);

  if ($("formTitle")) $("formTitle").textContent = "Nuevo producto";

  $("productFormPanel")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  $("name")?.focus();
}

function openCustomerForm() {
  showView("fiadoView");
  showElement("addCustomerPanel", true);
  message("fiadoMsg", "");
  $("customerName")?.focus();

  $("addCustomerPanel")?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

$("addProductBtn")?.addEventListener("click", () => {
  if (currentView === "fiadoView") {
    openCustomerForm();
  } else {
    openProductForm();
  }
});

$("cancelBtn")?.addEventListener("click", () => {
  showElement("productFormPanel", false);
  resetForm();
});

$("cancelCustomerBtn")?.addEventListener("click", () => {
  showElement("addCustomerPanel", false);
  $("addCustomerForm")?.reset();
});

$("menuBtn")?.addEventListener("click", () => {
  showElement("sideMenu", true);
  showElement("menuOverlay", true);
});

$("menuOverlay")?.addEventListener("click", closeMenu);

$("navHome")?.addEventListener("click", () => showView("catalogView"));
$("navProducts")?.addEventListener("click", () => showView("catalogView"));
$("navCategories")?.addEventListener("click", () => {
  showView("catalogView");
  $("categorySection")?.scrollIntoView({ behavior: "smooth" });
});
$("navFiado")?.addEventListener("click", () => showView("fiadoView"));
$("navSettings")?.addEventListener("click", () => showView("settingsView"));
$("navAdmin")?.addEventListener("click", () => {
  if (isOwner) showView("adminView");
});

$("logoutBtn")?.addEventListener("click", async () => {
  await supabase.auth.signOut();
  location.reload();
});

/* AUTENTICACIÓN */

$("loginForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("loginEmail")?.value.trim();
  const password = $("loginPassword")?.value;

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    message("authMsg", error.message, true);
  } else {
    message("authMsg", "Iniciando sesión...");
  }
});

$("signupForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("signupEmail")?.value.trim();
  const password = $("signupPassword")?.value;

  const { error } = await supabase.auth.signUp({
    email,
    password
  });

  if (error) {
    message("authMsg", error.message, true);
  } else {
    message("authMsg", "Cuenta creada. Revisa tu correo si se solicita confirmación.");
  }
});

async function refreshSession() {
  const { data } = await supabase.auth.getSession();
  currentUser = data.session?.user || null;

  showElement("authPanel", !currentUser);
  showElement("appPanel", !!currentUser);

  if (!currentUser) return;

  await checkOwner();
  await loadProducts();
  await loadFiado();
  loadSettings();

  showView("catalogView");
}

async function checkOwner() {
  const { data } = await supabase
    .from("app_roles")
    .select("role")
    .eq("user_id", currentUser.id)
    .maybeSingle();

  isOwner = data?.role === "owner";

  showElement("navAdmin", isOwner);
  showElement("adminView", false);
}

/* PRODUCTOS */

async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("name");

  if (error) {
    console.error(error);
    return;
  }

  products = data || [];
  renderProducts();
}

function renderCategories() {
  const container = $("categoryButtons");
  if (!container) return;

  const categories = [
    "Todos",
    ...new Set(products.map(p => p.category).filter(Boolean))
  ];

  container.innerHTML = categories.map(category => `
    <button class="category-button ${selectedCategory === category ? "active" : ""}"
      data-category="${escapeHTML(category)}">
      ${escapeHTML(category)}
    </button>
  `).join("");

  container.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;
      renderProducts();
    });
  });
}

function renderProducts() {
  renderCategories();

  const grid = $("productGrid");
  if (!grid) return;

  const search = ($("search")?.value || "").toLowerCase();

  const filtered = products.filter(product => {
    const matchesCategory =
      selectedCategory === "Todos" ||
      product.category === selectedCategory;

    const matchesSearch = [
      product.name,
      product.brand,
      product.presentation,
      product.category
    ].some(value => String(value || "").toLowerCase().includes(search));

    return matchesCategory && matchesSearch;
  });

  if ($("count")) $("count").textContent = filtered.length;

  grid.innerHTML = filtered.map(product => `
    <article class="product-card">
      ${product.photo_url ? `
        <img src="${escapeHTML(product.photo_url)}" alt="${escapeHTML(product.name)}">
      ` : ""}
      <div class="product-info">
        <h3>${escapeHTML(product.name)}</h3>
        <p>${escapeHTML(product.brand || "")} ${escapeHTML(product.presentation || "")}</p>
        <strong>${money(product.price)}</strong>
        <div class="product-actions">
          <button data-edit="${product.id}">Editar</button>
          <button data-delete="${product.id}">Eliminar</button>
        </div>
      </div>
    </article>
  `).join("");

  grid.querySelectorAll("[data-edit]").forEach(button => {
    button.addEventListener("click", () => editProduct(button.dataset.edit));
  });

  grid.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => deleteProduct(button.dataset.delete));
  });
}

$("search")?.addEventListener("input", renderProducts);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

async function editProduct(id) {
  const product = products.find(p => String(p.id) === String(id));
  if (!product) return;

  openProductForm();

  $("productId").value = product.id;
  $("name").value = product.name || "";
  $("brand").value = product.brand || "";
  $("presentation").value = product.presentation || "";
  $("category").value = product.category || "";
  $("cost").value = product.cost || "";
  $("price").value = product.price || "";

  currentPhotoUrl = product.photo_url || "";

  if (currentPhotoUrl && $("preview")) {
    $("preview").src = currentPhotoUrl;
    $("preview").classList.remove("hidden");
  }

  if ($("formTitle")) $("formTitle").textContent = "Editar producto";
}

async function deleteProduct(id) {
  if (!confirm("¿Seguro que deseas eliminar este producto?")) return;

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadProducts();
}

$("photo")?.addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;

  if ($("preview")) {
    $("preview").src = URL.createObjectURL(file);
    $("preview").classList.remove("hidden");
  }
});

$("productForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const saveButton = $("saveBtn");
  if (saveButton) saveButton.disabled = true;

  try {
    let photoUrl = currentPhotoUrl;
    const file = $("photo")?.files?.[0];

    if (file) {
      const extension = file.name.split(".").pop();
      const fileName = `${currentUser.id}/${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("product-photos")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from("product-photos")
        .getPublicUrl(fileName);

      photoUrl = data.publicUrl;
    }

    const product = {
      user_id: currentUser.id,
      name: $("name").value.trim(),
      brand: $("brand")?.value.trim() || "",
      presentation: $("presentation")?.value.trim() || "",
      category: $("category")?.value.trim() || "",
      cost: Number($("cost")?.value || 0),
      price: Number($("price").value || 0),
      photo_url: photoUrl
    };

    const id = $("productId")?.value;

    const query = id
      ? supabase.from("products").update(product).eq("id", id).eq("user_id", currentUser.id)
      : supabase.from("products").insert(product);

    const { error } = await query;
    if (error) throw error;

    resetForm();
    showElement("productFormPanel", false);
    await loadProducts();
    alert("Producto guardado correctamente.");

  } catch (error) {
    message("formMsg", error.message, true);
  } finally {
    if (saveButton) saveButton.disabled = false;
  }
});

/* FIADO */

async function loadFiado() {
  if (!currentUser) return;

  const [customersResult, entriesResult] = await Promise.all([
    supabase
      .from("fiado_customers")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("name"),

    supabase
      .from("fiado_entries")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false })
  ]);

  if (customersResult.error) {
    message("fiadoMsg", customersResult.error.message, true);
    return;
  }

  if (entriesResult.error) {
    message("fiadoMsg", entriesResult.error.message, true);
    return;
  }

  fiadoCustomers = customersResult.data || [];
  fiadoEntries = entriesResult.data || [];

  renderFiado();
}

$("addCustomerForm")?.addEventListener("submit", async event => {
  event.preventDefault();

  const name = $("customerName")?.value.trim();
  if (!name) return;

  const { error } = await supabase
    .from("fiado_customers")
    .insert({
      user_id: currentUser.id,
      name
    });

  if (error) {
    message("fiadoMsg", error.message, true);
    return;
  }

  $("addCustomerForm").reset();
  showElement("addCustomerPanel", false);
  message("fiadoMsg", "Cliente agregado correctamente.");
  await loadFiado();
});

function customerBalance(customerId) {
  return fiadoEntries
    .filter(entry =>
      String(entry.customer_id) === String(customerId) &&
      !entry.paid
    )
    .reduce((total, entry) => {
      const amount = Number(entry.amount || 0);
      const paid = Number(entry.paid_amount || 0);
      return total + Math.max(0, amount - paid);
    }, 0);
}

function renderFiado() {
  const list = $("fiadoList");
  if (!list) return;

  const search = ($("fiadoSearch")?.value || "").toLowerCase();

  const total = fiadoCustomers.reduce(
    (sum, customer) => sum + customerBalance(customer.id),
    0
  );

  if ($("fiadoTotal")) $("fiadoTotal").textContent = money(total);

  const filtered = fiadoCustomers.filter(customer =>
    String(customer.name || "").toLowerCase().includes(search)
  );

  list.innerHTML = filtered.map(customer => {
    const entries = fiadoEntries.filter(
      entry => String(entry.customer_id) === String(customer.id)
    );

    const balance = customerBalance(customer.id);

    return `
      <article class="fiado-card">
        <div class="fiado-header">
          <h3>${escapeHTML(customer.name)}</h3>
          <strong>Debe: ${money(balance)}</strong>
        </div>

        ${balance > 0 ? `
          <div class="fiado-payment">
            <input
              type="number"
              id="payment-${customer.id}"
              min="0.01"
              max="${balance}"
              step="0.01"
              placeholder="Cantidad del abono"
            >
            <button data-payment="${customer.id}">Registrar abono</button>
          </div>
        ` : `<p>Sin saldo pendiente.</p>`}

        <div class="fiado-history">
          <strong>Historial</strong>
          ${entries.map(entry => {
            const amount = Number(entry.amount || 0);
            const paid = Number(entry.paid_amount || 0);
            const remaining = Math.max(0, amount - paid);

            return `
              <div class="fiado-entry">
                <span>${escapeHTML(entry.note || "Deuda")}</span>
                <span>Deuda: ${money(amount)}</span>
                <span>Abonado: ${money(paid)}</span>
                <strong>${entry.paid ? "Pagado" : `Pendiente: ${money(remaining)}`}</strong>
                <small>${entry.created_at ? new Date(entry.created_at).toLocaleDateString("es-MX") : ""}</small>
              </div>
            `;
          }).join("")}
        </div>

        <button class="danger-button" data-delete-customer="${customer.id}">
          Eliminar cliente
        </button>
      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-payment]").forEach(button => {
    button.addEventListener("click", () => payFiado(button.dataset.payment));
  });

  list.querySelectorAll("[data-delete-customer]").forEach(button => {
    button.addEventListener("click", () => deleteCustomer(button.dataset.deleteCustomer));
  });
}

$("fiadoSearch")?.addEventListener("input", renderFiado);

async function payFiado(customerId) {
  const input = $(`payment-${customerId}`);
  const payment = Number(input?.value || 0);
  const balance = customerBalance(customerId);

  if (!Number.isFinite(payment) || payment <= 0) {
    alert("Ingresa una cantidad válida.");
    return;
  }

  if (payment > balance + 0.001) {
    alert(`El abono no puede ser mayor al saldo pendiente de ${money(balance)}.`);
    return;
  }

  let remainingPayment = payment;

  const unpaidEntries = fiadoEntries
    .filter(entry =>
      String(entry.customer_id) === String(customerId) &&
      !entry.paid
    )
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  for (const entry of unpaidEntries) {
    if (remainingPayment <= 0) break;

    const amount = Number(entry.amount || 0);
    const alreadyPaid = Number(entry.paid_amount || 0);
    const remainingDebt = Math.max(0, amount - alreadyPaid);

    if (remainingDebt <= 0) continue;

    const applied = Math.min(remainingPayment, remainingDebt);
    const newPaidAmount = alreadyPaid + applied;
    const fullyPaid = newPaidAmount >= amount - 0.001;

    const { error } = await supabase
      .from("fiado_entries")
      .update({
        paid_amount: newPaidAmount,
        paid: fullyPaid,
        paid_at: fullyPaid ? new Date().toISOString() : null
      })
      .eq("id", entry.id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert("Error al registrar el abono: " + error.message);
      await loadFiado();
      return;
    }

    remainingPayment -= applied;
  }

  message("fiadoMsg", `Abono de ${money(payment)} registrado correctamente.`);
  await loadFiado();
}

async function deleteCustomer(id) {
  if (!confirm("¿Eliminar este cliente y su historial de fiado?")) return;

  const { error } = await supabase
    .from("fiado_customers")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert(error.message);
    return;
  }

  await loadFiado();
}

/* ADMINISTRACIÓN */

async function loadAdminUsers() {
  if (!isOwner) return;

  message("adminMsg", "Cargando usuarios...");

  const { data, error } = await supabase.functions.invoke("admin-panel", {
    body: { action: "list_users" }
  });

  if (error) {
    message("adminMsg", error.message, true);
    return;
  }

  adminUsers = data?.users || data || [];

  if ($("adminCount")) $("adminCount").textContent = adminUsers.length;

  const container = $("adminUsers");
  if (!container) return;

  container.innerHTML = adminUsers.map(user => `
    <div class="admin-user">
      <strong>${escapeHTML(user.email || "Sin correo")}</strong>
      <span>${user.is_active === false ? "Inactivo" : "Activo"}</span>
      <span>${escapeHTML(user.role || "Usuario")}</span>
    </div>
  `).join("");

  message("adminMsg", "");
}

$("refreshAdminBtn")?.addEventListener("click", loadAdminUsers);

/* CONFIGURACIÓN */

function loadSettings() {
  const settings = JSON.parse(localStorage.getItem("miAbarrotesSettings") || "{}");

  if ($("storeName")) $("storeName").value = settings.storeName || "";
  if ($("themeColor")) $("themeColor").value = settings.themeColor || "#176b45";
  if ($("themeBackground")) $("themeBackground").value = settings.themeBackground || "#f3f6f4";
  if ($("darkMode")) $("darkMode").checked = !!settings.darkMode;

  applySettings(settings);
}

function applySettings(settings) {
  document.documentElement.style.setProperty(
    "--green",
    settings.themeColor || "#176b45"
  );

  document.documentElement.style.setProperty(
    "--background",
    settings.themeBackground || "#f3f6f4"
  );

  document.body.classList.toggle("dark-mode", !!settings.darkMode);

  if ($("storeTitle")) {
    $("storeTitle").textContent = settings.storeName || "Mi Abarrotes";
  }
}

$("saveSettings")?.addEventListener("click", () => {
  const settings = {
    storeName: $("storeName")?.value.trim() || "",
    themeColor: $("themeColor")?.value || "#176b45",
    themeBackground: $("themeBackground")?.value || "#f3f6f4",
    darkMode: $("darkMode")?.checked || false
  };

  localStorage.setItem("miAbarrotesSettings", JSON.stringify(settings));
  applySettings(settings);
  message("settingsMsg", "Configuración guardada.");
});

$("resetSettings")?.addEventListener("click", () => {
  localStorage.removeItem("miAbarrotesSettings");
  loadSettings();
  message("settingsMsg", "Configuración restaurada.");
});

/* INICIO */

supabase.auth.onAuthStateChange(() => {
  setTimeout(refreshSession, 0);
});

refreshSession();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(console.error);
  });
}
