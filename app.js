
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://mptfffjhyliwtnroqkrn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_YBlZ0UwTOyEuwZIOoWRAhA_zPvlfuOl";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);

let currentUser = null;
let products = [];
let currentPhotoUrl = null;
let selectedCategory = "";
let fiadoCustomers = [];
let fiadoEntries = [];
let adminUsers = [];
let isOwner = false;
let currentView = "catalogView";

function msg(id, text, error = false) {
  if (!$(id)) return;
  $(id).textContent = text;
  $(id).style.color = error ? "#b42318" : "#176b45";
}

function money(value) {
  return Number(value).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN"
  });
}

function normalizeCategory(value) {
  return String(value || "").trim().toLowerCase();
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// SESIÓN

async function refreshSession() {
  const { data: { session } } = await supabase.auth.getSession();

  currentUser = session?.user || null;

  $("authPanel").classList.toggle("hidden", !!currentUser);
  $("appPanel").classList.toggle("hidden", !currentUser);
  $("logoutBtn").classList.toggle("hidden", !currentUser);
  $("addProductBtn").classList.toggle("hidden", !currentUser);
  $("menuBtn").classList.toggle("hidden", !currentUser);

  if (currentUser) {
    await loadProducts();
    await loadFiado();
    await loadAdminUsers();
    showView(currentView);
  } else {
    isOwner = false;
    adminUsers = [];
    $("navAdmin")?.classList.add("hidden");
    $("adminView")?.classList.add("hidden");
  }
}

// REGISTRO

$("signupBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || password.length < 6) {
    msg("authMsg", "Escribe un correo y contraseña de al menos 6 caracteres.", true);
    return;
  }

  const { error } = await supabase.auth.signUp({ email, password });

  msg(
    "authMsg",
    error
      ? error.message
      : "Cuenta creada. Si Supabase pide confirmar correo, revisa tu bandeja. Después inicia sesión.",
    !!error
  );
});

// INICIAR SESIÓN

$("loginBtn").addEventListener("click", async () => {
  const { error } = await supabase.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });

  msg("authMsg", error ? error.message : "Sesión iniciada.", !!error);

  if (!error) {
    await refreshSession();
  }
});

// CERRAR SESIÓN

$("logoutBtn").addEventListener("click", async () => {
  await supabase.auth.signOut();
  await refreshSession();
});

// CARGAR PRODUCTOS

async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("name");

  if (error) {
    msg("formMsg", "No pude cargar los productos: " + error.message, true);
    return;
  }

  products = data || [];

  renderCategoryButtons();
  renderProducts();
}

// CATEGORÍAS AUTOMÁTICAS

function renderCategoryButtons() {
  const existingCategories = [
    ...new Map(
      products
        .map(p => String(p.category || "").trim())
        .filter(cat => cat !== "")
        .map(cat => [normalizeCategory(cat), cat])
    ).values()
  ].sort((a, b) => a.localeCompare(b, "es"));

  const allCategories = ["Todos", ...existingCategories];

  if (
    selectedCategory &&
    !existingCategories.some(cat =>
      normalizeCategory(cat) === normalizeCategory(selectedCategory)
    )
  ) {
    selectedCategory = "";
  }

  $("categoryButtons").innerHTML = allCategories.map(cat => `
    <button
      type="button"
      class="category-btn ${
        normalizeCategory(selectedCategory) ===
        normalizeCategory(cat === "Todos" ? "" : cat) ? "active" : ""
      }"
      data-category="${escapeHtml(cat === "Todos" ? "" : cat)}"
    >
      ${escapeHtml(cat)}
    </button>
  `).join("");

  document.querySelectorAll("[data-category]").forEach(button => {
    button.onclick = () => {
      selectedCategory = button.dataset.category;
      $("categoryFilter").value = selectedCategory;
      renderCategoryButtons();
      renderProducts();
    };
  });
}

// MOSTRAR PRODUCTOS

function renderProducts() {
  const term = $("search").value.toLowerCase().trim();
  const cat = normalizeCategory(selectedCategory);

  const list = products.filter(p =>
    (
      p.name + " " +
      (p.brand || "") + " " +
      (p.presentation || "")
    ).toLowerCase().includes(term) &&
    (!cat || normalizeCategory(p.category) === cat)
  );

  $("count").textContent = `${list.length} producto(s)`;

  $("catalogTitle").textContent =
    selectedCategory || (term ? "Resultados de búsqueda" : "Todos los productos");

  $("productGrid").innerHTML = list.map(p => `
    <article class="product">

      ${p.photo_url ? `
        <img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}">
      ` : ""}

      <div class="details">
        <h3>${escapeHtml(p.name)}</h3>

        ${p.brand ? `<p class="meta">${escapeHtml(p.brand)}</p>` : ""}
        ${p.presentation ? `<p class="meta">${escapeHtml(p.presentation)}</p>` : ""}

        <div class="price">${money(p.price)}</div>

        ${p.cost !== null && p.cost !== "" ? `
          <p class="meta">
            Ganancia estimada:
            ${money(Number(p.price) - Number(p.cost))}
          </p>
        ` : ""}

        <div class="product-actions">
          <button type="button" data-edit="${escapeHtml(p.id)}">Editar</button>
          <button type="button" class="secondary" data-delete="${escapeHtml(p.id)}">Borrar</button>
        </div>
      </div>

    </article>
  `).join("");

  document.querySelectorAll("[data-edit]").forEach(button => {
    button.onclick = () => editProduct(button.dataset.edit);
  });

  document.querySelectorAll("[data-delete]").forEach(button => {
    button.onclick = () => deleteProduct(button.dataset.delete);
  });
}

// BUSCADOR

$("search").addEventListener("input", renderProducts);

// FILTRO DE CATEGORÍA

$("categoryFilter").addEventListener("change", () => {
  selectedCategory = $("categoryFilter").value;
  renderCategoryButtons();
  renderProducts();
});

// BOTÓN SUPERIOR: NUEVO PRODUCTO O NUEVO CLIENTE

$("addProductBtn").addEventListener("click", () => {
  if (currentView === "fiadoView") {
    $("addCustomerPanel").classList.remove("hidden");
    $("customerName").focus();

    $("addCustomerPanel").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    return;
  }

  showView("catalogView");
  resetForm();

  $("productFormPanel").classList.remove("hidden");
  $("formTitle").textContent = "Nuevo producto";
  $("name").focus();

  $("productFormPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
});

// PREVISUALIZAR FOTO

$("photo").addEventListener("change", () => {
  const file = $("photo").files[0];

  if (file) {
    $("preview").src = URL.createObjectURL(file);
    $("preview").classList.remove("hidden");
  } else if (currentPhotoUrl) {
    $("preview").src = currentPhotoUrl;
    $("preview").classList.remove("hidden");
  } else {
    $("preview").removeAttribute("src");
    $("preview").classList.add("hidden");
  }
});

// LIMPIAR FORMULARIO

function resetForm() {
  $("productForm").reset();

  $("productId").value = "";
  currentPhotoUrl = null;

  $("preview").removeAttribute("src");
  $("preview").classList.add("hidden");

  $("formTitle").textContent = "Nuevo producto";
  $("saveBtn").textContent = "Guardar producto";

  $("productFormPanel").classList.add("hidden");
}

// CANCELAR PRODUCTO

$("cancelBtn").onclick = resetForm;

// GUARDAR PRODUCTO

$("productForm").addEventListener("submit", async e => {
  e.preventDefault();

  if (!currentUser) {
    msg("formMsg", "Inicia sesión primero.", true);
    return;
  }

  const id = $("productId").value;
  const name = $("name").value.trim();
  const price = Number($("price").value);
  const cost = $("cost").value === "" ? null : Number($("cost").value);

  if (!name || !Number.isFinite(price) || price < 0) {
    msg("formMsg", "Revisa el nombre y precio.", true);
    return;
  }

  let photoUrl = currentPhotoUrl;
  const file = $("photo").files[0];

  if (file) {
    if (!file.type.startsWith("image/")) {
      msg("formMsg", "El archivo debe ser una imagen.", true);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      msg("formMsg", "La foto debe pesar menos de 5 MB.", true);
      return;
    }

    const ext = file.name.split(".").pop()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "jpg";

    const path = `${currentUser.id}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("product-photos")
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (uploadError) {
      msg("formMsg", "Error al subir foto: " + uploadError.message, true);
      return;
    }

    const { data } = supabase.storage
      .from("product-photos")
      .getPublicUrl(path);

    photoUrl = data.publicUrl;
  }

  const row = {
    user_id: currentUser.id,
    name,
    brand: $("brand").value.trim(),
    presentation: $("presentation").value.trim(),
    category: $("category").value,
    price,
    cost,
    photo_url: photoUrl
  };

  const result = id
    ? await supabase.from("products")
        .update(row)
        .eq("id", id)
        .eq("user_id", currentUser.id)
    : await supabase.from("products").insert(row);

  if (result.error) {
    msg("formMsg", "No se guardó: " + result.error.message, true);
    return;
  }

  resetForm();
  await loadProducts();

  msg("formMsg", "Producto guardado correctamente.");
});

// EDITAR PRODUCTO

function editProduct(id) {
  const p = products.find(x => String(x.id) === String(id));

  if (!p) return;

  $("productId").value = p.id;
  $("name").value = p.name;
  $("brand").value = p.brand || "";
  $("presentation").value = p.presentation || "";
  $("category").value = p.category || "Otros";
  $("cost").value = p.cost ?? "";
  $("price").value = p.price;

  currentPhotoUrl = p.photo_url;

  if (p.photo_url) {
    $("preview").src = p.photo_url;
    $("preview").classList.remove("hidden");
  } else {
    $("preview").removeAttribute("src");
    $("preview").classList.add("hidden");
  }

  $("formTitle").textContent = "Editar producto";
  $("saveBtn").textContent = "Actualizar producto";

  $("productFormPanel").classList.remove("hidden");

  $("productFormPanel").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// BORRAR PRODUCTO

async function deleteProduct(id) {
  const p = products.find(x => String(x.id) === String(id));

  if (!p) return;

  if (!confirm(`¿Borrar ${p.name}? Esta acción no se puede deshacer.`)) {
    return;
  }

  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert("No se pudo borrar: " + error.message);
    return;
  }

  await loadProducts();
}

// APLICACIÓN INSTALABLE

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js");
  });
}

// NAVEGACIÓN DEL MENÚ

function showView(view) {
  currentView = view;

  [
    "catalogView",
    "fiadoView",
    "settingsView",
    "adminView"
  ].forEach(id => $(id)?.classList.add("hidden"));

  $("productFormPanel")?.classList.add("hidden");
  $("addCustomerPanel")?.classList.add("hidden");

  $(view)?.classList.remove("hidden");

  $("sideMenu")?.classList.add("hidden");
  $("menuOverlay")?.classList.add("hidden");

  const addButton = $("addProductBtn");

  if (view === "catalogView") {
    addButton.textContent = "+ Nuevo producto";
    addButton.classList.remove("hidden");
    renderCategoryButtons();
    renderProducts();
  } else if (view === "fiadoView") {
    addButton.textContent = "+ Nuevo cliente";
    addButton.classList.remove("hidden");
    renderFiado();
  } else {
    addButton.classList.add("hidden");
  }

  if (view === "adminView" && isOwner) {
    renderAdminUsers();
  }
}

$("menuBtn")?.addEventListener("click", () => {
  $("sideMenu").classList.toggle("hidden");
  $("menuOverlay").classList.toggle("hidden");
});

$("menuOverlay")?.addEventListener("click", () => {
  $("sideMenu").classList.add("hidden");
  $("menuOverlay").classList.add("hidden");
});

$("navHome")?.addEventListener("click", () => showView("catalogView"));

$("navCategories")?.addEventListener("click", () => {
  showView("catalogView");
  $("categorySection")?.scrollIntoView({ behavior: "smooth" });
});

$("navProducts")?.addEventListener("click", () => {
  showView("catalogView");
  $("search")?.focus();
  $("productGrid")?.scrollIntoView({ behavior: "smooth" });
});

$("navFiado")?.addEventListener("click", () => showView("fiadoView"));

$("navSettings")?.addEventListener("click", () => showView("settingsView"));

$("navAdmin")?.addEventListener("click", () => {
  if (!isOwner) return;
  showView("adminView");
  loadAdminUsers();
});

// FIADO: CLIENTES Y MOVIMIENTOS

async function loadFiado() {
  if (!currentUser || !$("fiadoList")) return;

  const c = await supabase
    .from("fiado_customers")
    .select("*")
    .order("name");

  const e = await supabase
    .from("fiado_entries")
    .select("*")
    .order("created_at", { ascending: false });

  if (c.error || e.error) {
    $("fiadoMsg").textContent =
      "No pude cargar fiado. Revisa las tablas y permisos de Supabase.";

    $("fiadoMsg").style.color = "#b42318";
    return;
  }

  fiadoCustomers = c.data || [];
  fiadoEntries = e.data || [];

  renderFiado();
}

// CALCULAR SALDO PENDIENTE

function customerBalance(customerId) {
  return fiadoEntries
    .filter(x => x.customer_id === customerId && !x.paid)
    .reduce((sum, x) => {
      const amount = Number(x.amount || 0);
      const paidAmount = Number(x.paid_amount || 0);
      return sum + Math.max(0, amount - paidAmount);
    }, 0);
}

// MOSTRAR CLIENTES Y SUS CUENTAS

function renderFiado() {
  const term = ($("fiadoSearch")?.value || "").trim().toLowerCase();

  const list = fiadoCustomers.filter(c =>
    c.name.toLowerCase().includes(term)
  );

  const total = fiadoCustomers.reduce(
    (sum, c) => sum + customerBalance(c.id),
    0
  );

  $("fiadoTotal").textContent = money(total);

  $("fiadoList").innerHTML = list.map(c => {
    const entries = fiadoEntries.filter(x => x.customer_id === c.id);
    const due = entries.filter(x => !x.paid && customerBalanceForEntry(x) > 0);
    const balance = customerBalance(c.id);

    return `<article class="fiado-card">
      <div class="fiado-card-head">
        <div>
          <h3>${escapeHtml(c.name)}</h3>
          <p class="muted">${due.length} movimiento(s) pendiente(s)</p>
        </div>
        <strong class="fiado-balance">${money(balance)}</strong>
      </div>

      <div class="fiado-add-row">
        <input type="number" min="0.01" step="0.01"
          id="amount-${c.id}" placeholder="Importe $">

        <input id="note-${c.id}"
          placeholder="Nota (opcional, ej. mandado)">

        <button data-addfiado="${c.id}">Anotar</button>
      </div>

      ${balance > 0 ? `
        <div class="fiado-add-row">
          <input
            type="number"
            min="0.01"
            step="0.01"
            max="${balance.toFixed(2)}"
            id="payment-${c.id}"
            placeholder="Cantidad del abono"
          >
          <button type="button" data-payfiado="${c.id}">
            Registrar abono
          </button>
        </div>
        <p class="muted">Puedes abonar una parte o liquidar todo el saldo.</p>
      ` : `<span class="paid-tag">Cuenta al corriente</span>`}

      ${entries.length ? `
        <details>
          <summary>Ver historial (${entries.length})</summary>
          <div class="fiado-history">
            ${entries.map(x => {
              const amount = Number(x.amount || 0);
              const paidAmount = Number(x.paid_amount || 0);
              const remaining = x.paid
                ? 0
                : Math.max(0, amount - paidAmount);

              let status = "PENDIENTE";

              if (x.paid || remaining <= 0) {
                status = "PAGADO";
              } else if (paidAmount > 0) {
                status = "ABONO PARCIAL";
              }

              return `
                <div class="history-row">
                  <span>
                    ${escapeHtml(x.note || "Fiado")}
                    <small>
                      ${new Date(x.created_at).toLocaleDateString("es-MX")}
                      · ${status}
                      ${paidAmount > 0 ? ` · Abonado: ${money(paidAmount)}` : ""}
                      ${remaining > 0 && paidAmount > 0 ? ` · Restante: ${money(remaining)}` : ""}
                    </small>
                  </span>
                  <b>${money(x.amount)}</b>
                </div>
              `;
            }).join("")}
          </div>
        </details>
      ` : `<p class="muted">Sin movimientos todavía.</p>`}

      <button class="secondary small-btn" data-deletecustomer="${c.id}">
        Eliminar cliente
      </button>
    </article>`;
  }).join("") || `<p class="muted">No hay clientes con ese nombre.</p>`;

  document.querySelectorAll("[data-addfiado]").forEach(b =>
    b.onclick = () => addFiado(b.dataset.addfiado)
  );

  document.querySelectorAll("[data-payfiado]").forEach(b =>
    b.onclick = () => payFiado(b.dataset.payfiado)
  );

  document.querySelectorAll("[data-deletecustomer]").forEach(b =>
    b.onclick = () => deleteFiadoCustomer(b.dataset.deletecustomer)
  );
}

function customerBalanceForEntry(entry) {
  const amount = Number(entry.amount || 0);
  const paidAmount = Number(entry.paid_amount || 0);

  if (entry.paid) return 0;

  return Math.max(0, amount - paidAmount);
}

$("fiadoSearch")?.addEventListener("input", renderFiado);

// AGREGAR CLIENTE

$("addCustomerForm")?.addEventListener("submit", async e => {
  e.preventDefault();

  const name = $("customerName").value.trim();

  if (!name || !currentUser) return;

  const { error } = await supabase
    .from("fiado_customers")
    .insert({ user_id: currentUser.id, name });

  if (error) {
    msg("fiadoMsg", error.message, true);
    return;
  }

  $("customerName").value = "";
  $("addCustomerPanel").classList.add("hidden");

  msg("fiadoMsg", "Cliente agregado correctamente.");

  await loadFiado();
});

// CANCELAR NUEVO CLIENTE

$("cancelCustomerBtn")?.addEventListener("click", () => {
  $("addCustomerForm").reset();
  $("addCustomerPanel").classList.add("hidden");
});

// ANOTAR FIADO

async function addFiado(id) {
  const amount = Number($(`amount-${id}`).value);
  const note = $(`note-${id}`).value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Escribe un importe válido.");
    return;
  }

  const { error } = await supabase
    .from("fiado_entries")
    .insert({
      user_id: currentUser.id,
      customer_id: id,
      amount,
      paid_amount: 0,
      paid: false,
      note
    });

  if (error) {
    alert("No se pudo anotar: " + error.message);
    return;
  }

  await loadFiado();
}

// REGISTRAR ABONO PARCIAL O LIQUIDAR SALDO

async function payFiado(id) {
  const input = $(`payment-${id}`);
  const payment = Number(input?.value);

  const balance = customerBalance(id);

  if (!Number.isFinite(payment) || payment <= 0) {
    alert("Escribe una cantidad válida para el abono.");
    return;
  }

  if (payment > balance + 0.001) {
    alert(`El abono no puede ser mayor al saldo pendiente de ${money(balance)}.`);
    return;
  }

  if (!confirm(`¿Registrar un abono de ${money(payment)}?`)) {
    return;
  }

  // Se aplica primero a los fiados más antiguos.
  const pendingEntries = fiadoEntries
    .filter(x => x.customer_id === id && !x.paid)
    .slice()
    .sort((a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

  let remainingPayment = Math.round(payment * 100);

  for (const entry of pendingEntries) {
    if (remainingPayment <= 0) break;

    const amountCents = Math.round(Number(entry.amount || 0) * 100);
    const alreadyPaidCents = Math.round(Number(entry.paid_amount || 0) * 100);
    const dueCents = Math.max(0, amountCents - alreadyPaidCents);

    if (dueCents <= 0) continue;

    const appliedCents = Math.min(remainingPayment, dueCents);
    const newPaidCents = alreadyPaidCents + appliedCents;
    const isPaid = newPaidCents >= amountCents;

    const { error } = await supabase
      .from("fiado_entries")
      .update({
        paid_amount: newPaidCents / 100,
        paid: isPaid,
        paid_at: isPaid ? new Date().toISOString() : null
      })
      .eq("id", entry.id)
      .eq("user_id", currentUser.id);

    if (error) {
      alert("No se pudo registrar el abono: " + error.message);
      await loadFiado();
      return;
    }

    remainingPayment -= appliedCents;
  }

  await loadFiado();

  alert(`Abono de ${money(payment)} registrado correctamente.`);
}

// ELIMINAR CLIENTE

async function deleteFiadoCustomer(id) {
  if (!confirm("¿Eliminar este cliente y su historial de fiado?")) return;

  const { error } = await supabase
    .from("fiado_customers")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert("No se pudo eliminar: " + error.message);
    return;
  }

  await loadFiado();
}

// PANEL DEL PROPIETARIO

async function loadAdminUsers() {
  if (!currentUser) return;

  $("adminMsg").textContent = "Cargando usuarios...";
  $("navAdmin")?.classList.add("hidden");

  const { data, error } = await supabase.functions.invoke(
    "admin-panel",
    {
      body: { action: "list_users" }
    }
  );

  if (error || data?.error) {
    isOwner = false;
    adminUsers = [];

    $("adminMsg").textContent =
      data?.error || error?.message || "Error al cargar usuarios.";

    $("navAdmin")?.classList.add("hidden");
    console.error("Error Admin:", error, data);
    return;
  }

  isOwner = true;
  adminUsers = data.users || [];

  $("navAdmin")?.classList.remove("hidden");

  renderAdminUsers();

  $("adminMsg").textContent = "Usuarios cargados correctamente.";
}

function renderAdminUsers() {
  if (!isOwner) return;

  $("adminCount").textContent =
    `${adminUsers.length} usuario(s) registrado(s)`;

  $("adminUsers").innerHTML = adminUsers.map(user => {
    const suspended = user.banned_until &&
      new Date(user.banned_until).getTime() > Date.now();

    const isProtected = user.role === "owner";

    const registered = user.created_at
      ? new Date(user.created_at).toLocaleDateString("es-MX")
      : "No disponible";

    const lastAccess = user.last_sign_in_at
      ? new Date(user.last_sign_in_at).toLocaleString("es-MX")
      : "Nunca ha iniciado sesión";

    return `
      <article class="panel" style="margin-top:12px">

        <h3>${escapeHtml(user.email || "Sin correo")}</h3>

        <p class="muted">Fecha de registro: ${registered}</p>
        <p class="muted">Último acceso: ${lastAccess}</p>

        <p>
          Estado:
          <strong>${suspended ? "Suspendida" : "Activa"}</strong>
        </p>

        <p>
          Rol:
          <strong>${
            isProtected ? "Propietario" :
            user.role === "admin" ? "Administrador" : "Usuario"
          }</strong>
        </p>

        ${isProtected ? `
          <p class="muted">Cuenta principal protegida.</p>
        ` : `
          <div class="product-actions" style="flex-wrap:wrap">

            <button
              type="button"
              data-user-action="${suspended ? "activate_user" : "deactivate_user"}"
              data-user-id="${escapeHtml(user.id)}">
              ${suspended ? "Activar" : "Desactivar"}
            </button>

            <button
              type="button"
              class="secondary"
              data-user-action="set_role"
              data-user-id="${escapeHtml(user.id)}"
              data-role="${user.role === "admin" ? "user" : "admin"}">
              ${user.role === "admin" ? "Quitar administrador" : "Hacer administrador"}
            </button>

            <button
              type="button"
              class="secondary"
              data-user-action="delete_user"
              data-user-id="${escapeHtml(user.id)}">
              Eliminar usuario
            </button>

          </div>
        `}
      </article>
    `;
  }).join("") || "<p>No hay usuarios registrados.</p>";

  document.querySelectorAll("[data-user-action]").forEach(button => {
    button.onclick = () => {
      manageUser(
        button.dataset.userAction,
        button.dataset.userId,
        button.dataset.role
      );
    };
  });
}

async function manageUser(action, userId, role) {
  if (!isOwner || !userId) return;

  const user = adminUsers.find(u => u.id === userId);

  if (!user || user.role === "owner") {
    alert("No puedes modificar la cuenta del propietario.");
    return;
  }

  let message = "";

  if (action === "activate_user") {
    message = `¿Activar la cuenta de ${user.email}?`;
  } else if (action === "deactivate_user") {
    message = `¿Desactivar la cuenta de ${user.email}?`;
  } else if (action === "set_role") {
    message = role === "admin"
      ? `¿Dar permisos de administrador a ${user.email}?`
      : `¿Quitar los permisos de administrador a ${user.email}?`;
  } else if (action === "delete_user") {
    message = `¿Eliminar definitivamente la cuenta de ${user.email}? Esta acción no se puede deshacer.`;
  } else {
    return;
  }

  if (!confirm(message)) return;

  $("adminMsg").textContent = "Aplicando cambios...";

  const body = {
    action,
    user_id: userId
  };

  if (action === "set_role") {
    body.role = role;
  }

  const { data, error } = await supabase.functions.invoke(
    "admin-panel",
    { body }
  );

  if (error || data?.error || !data?.success) {
    const detail = data?.detalle || data?.error || error?.message ||
      "No se pudo completar la acción.";

    $("adminMsg").textContent = "Error: " + detail;
    alert("No se pudo realizar el cambio: " + detail);
    return;
  }

  $("adminMsg").textContent = data.message || "Cambio realizado.";

  await loadAdminUsers();
}

$("refreshAdminBtn")?.addEventListener("click", loadAdminUsers);

// CONFIGURACIÓN VISUAL

const themeDefaults = {
  color: "#176b45",
  background: "#f3f6f4",
  dark: false,
  storeName: "Mi Abarrotes"
};

function loadTheme() {
  let t = { ...themeDefaults };

  try {
    t = {
      ...t,
      ...JSON.parse(localStorage.getItem("miAbarrotesTheme") || "{}")
    };
  } catch {}

  applyTheme(t);

  if ($("themeColor")) $("themeColor").value = t.color;
  if ($("themeBackground")) $("themeBackground").value = t.background;
  if ($("darkMode")) $("darkMode").checked = !!t.dark;
  if ($("storeName")) $("storeName").value = t.storeName || "Mi Abarrotes";
}

function applyTheme(t) {
  document.documentElement.style.setProperty(
    "--green",
    t.color || themeDefaults.color
  );

  document.documentElement.style.setProperty(
    "--green-dark",
    shadeColor(t.color || themeDefaults.color, -18)
  );

  document.documentElement.style.setProperty(
    "--background",
    t.dark ? "#151a17" : (t.background || themeDefaults.background)
  );

  document.documentElement.style.setProperty(
    "--white",
    t.dark ? "#202722" : "#ffffff"
  );

  document.documentElement.style.setProperty(
    "--text",
    t.dark ? "#e6eee8" : "#24352a"
  );

  document.documentElement.style.setProperty(
    "--muted",
    t.dark ? "#aab7ad" : "#718078"
  );

  document.documentElement.style.setProperty(
    "--border",
    t.dark ? "#354239" : "#e0e8e2"
  );

  document.documentElement.style.setProperty(
    "--green-light",
    t.dark ? "#263b2d" : "#e8f4ec"
  );

  if ($("storeTitle")) {
    $("storeTitle").textContent = t.storeName || "Mi Abarrotes";
  }

  const meta = document.querySelector('meta[name="theme-color"]');

  if (meta) {
    meta.setAttribute("content", t.color || themeDefaults.color);
  }
}

function shadeColor(hex, amount) {
  const n = parseInt(String(hex).replace("#", ""), 16);

  if (!Number.isFinite(n)) return "#105334";

  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));

  return "#" + (1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1);
}

$("saveSettings")?.addEventListener("click", () => {
  const t = {
    color: $("themeColor").value,
    background: $("themeBackground").value,
    dark: $("darkMode").checked,
    storeName: $("storeName").value.trim() || "Mi Abarrotes"
  };

  localStorage.setItem("miAbarrotesTheme", JSON.stringify(t));

  applyTheme(t);

  $("settingsMsg").textContent =
    "Configuración guardada en este dispositivo.";
});

$("resetSettings")?.addEventListener("click", () => {
  localStorage.removeItem("miAbarrotesTheme");
  loadTheme();

  $("settingsMsg").textContent = "Diseño restaurado.";
});

// INICIALIZACIÓN

supabase.auth.onAuthStateChange(() => {
  setTimeout(refreshSession, 0);
});

loadTheme();
refreshSession();
