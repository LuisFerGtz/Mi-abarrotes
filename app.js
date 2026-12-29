
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://mptfffjhyliwtnroqkrn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_YBlZ0UwTOyEuwZIOoWRAhA_zPvlfuOl";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);

let currentUser = null;
let products = [];
let currentPhotoUrl = null;
let selectedCategory = "";

function msg(id, text, error = false) {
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

  if (currentUser) {
    await loadProducts();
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

  msg("authMsg", error ? error.message :
    "Cuenta creada. Si Supabase pide confirmar correo, revisa tu bandeja. Después inicia sesión."
  );
});

// INICIAR SESIÓN

$("loginBtn").addEventListener("click", async () => {
  const { error } = await supabase.auth.signInWithPassword({
    email: $("email").value.trim(),
    password: $("password").value
  });

  msg("authMsg", error ? error.message : "Sesión iniciada.");

  if (!error) await refreshSession();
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

// CREAR LISTA DE CATEGORÍAS

function getCategories() {
  return [
    ...new Map(
      products
        .map(p => String(p.category || "").trim())
        .filter(cat => cat !== "")
        .map(cat => [normalizeCategory(cat), cat])
    ).values()
  ].sort((a, b) => a.localeCompare(b, "es"));
}

// MOSTRAR CATEGORÍAS

function renderCategoryButtons() {
  const allCategories = getCategories();

  $("categoryButtons").innerHTML = allCategories.map(cat => `
    <button
      type="button"
      class="category-btn"
      data-category="${escapeHtml(cat)}"
    >
      ${escapeHtml(cat)}
    </button>
  `).join("");

  document.querySelectorAll("[data-category]").forEach(button => {
    button.onclick = () => {
      selectedCategory = button.dataset.category;
      $("search").value = "";
      $("categoryFilter").value = selectedCategory;

      renderProducts();
    };
  });
}

// BOTÓN PARA REGRESAR A CATEGORÍAS

function createBackButton() {
  let button = $("backCategories");

  if (!button) {
    button = document.createElement("button");
    button.id = "backCategories";
    button.type = "button";
    button.textContent = "← Categorías";
    button.className = "secondary";

    button.addEventListener("click", () => {
      selectedCategory = "";
      $("search").value = "";
      $("categoryFilter").value = "";

      renderCategoryButtons();
      renderProducts();
    });

    $("catalogTitle").parentElement.appendChild(button);
  }

  return button;
}

// MOSTRAR PRODUCTOS O CATEGORÍAS

function renderProducts() {
  const term = $("search").value.toLowerCase().trim();
  const cat = normalizeCategory(selectedCategory);

  const showCategories = !cat && !term;

  $("categoryButtons").parentElement.style.display =
    showCategories ? "" : "none";

  $("productGrid").style.display =
    showCategories ? "none" : "";

  $("catalogTitle").parentElement.style.display =
    showCategories ? "none" : "flex";

  if (showCategories) {
    $("productGrid").innerHTML = "";
    return;
  }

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
    selectedCategory || "Resultados de búsqueda";

  createBackButton().style.display = "";

  if (list.length === 0) {
    $("productGrid").innerHTML = `
      <p class="muted">No hay productos en esta categoría.</p>
    `;
    return;
  }

  $("productGrid").innerHTML = list.map(p => `
    <article class="product">

      ${p.photo_url ? `
        <img src="${escapeHtml(p.photo_url)}" alt="${escapeHtml(p.name)}">
      ` : ""}

      <div class="details">
        <h3>${escapeHtml(p.name)}</h3>

        ${p.brand ? `
          <p class="meta">${escapeHtml(p.brand)}</p>
        ` : ""}

        ${p.presentation ? `
          <p class="meta">${escapeHtml(p.presentation)}</p>
        ` : ""}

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
  renderProducts();
});

// NUEVO PRODUCTO

$("addProductBtn").addEventListener("click", () => {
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

// CANCELAR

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

  const cost = $("cost").value === ""
    ? null
    : Number($("cost").value);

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

// SESIÓN

supabase.auth.onAuthStateChange(() => {
  setTimeout(refreshSession, 0);
});

refreshSession();

// APLICACIÓN INSTALABLE

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js");
  });
}
