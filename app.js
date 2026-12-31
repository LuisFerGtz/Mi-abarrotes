let isOwner = false;

function msg(id, text, error = false) {
  if (!$ (id)) return;
  if (!$(id)) return;
$(id).textContent = text;
$(id).style.color = error ? "#b42318" : "#176b45";
}
@@ -732,7 +732,7 @@ async function deleteFiadoCustomer(id) {
async function loadAdminUsers() {
if (!currentUser) return;

  $("adminMsg").textContent = "Verificando permisos...";
  $("adminMsg").textContent = "Cargando usuarios...";
$("navAdmin")?.classList.add("hidden");

const { data, error } = await supabase.functions.invoke(
@@ -742,32 +742,15 @@ async function loadAdminUsers() {
}
);

  console.log("Respuesta de administración:", data);
  console.log("Error de administración:", error);

if (error || data?.error) {
isOwner = false;
adminUsers = [];

$("adminMsg").textContent =
      "Error de administración: " +
      (data?.error || error?.message || "Error desconocido");
      data?.error || error?.message || "Error al cargar usuarios.";

$("navAdmin")?.classList.add("hidden");

    console.error("Detalle del error:", error);

    if (error?.context) {
      try {
        console.log(
          "RESPUESTA REAL DE SUPABASE:",
          await error.context.clone().text()
        );
      } catch (e) {
        console.log("No se pudo leer la respuesta:", e);
      }
    }

    console.error("Error Admin:", error, data);
return;
}

@@ -776,9 +759,6 @@ async function loadAdminUsers() {

$("navAdmin")?.classList.remove("hidden");

  $("adminCount").textContent =
    `${adminUsers.length} usuario(s) registrado(s)`;

renderAdminUsers();

$("adminMsg").textContent = "Usuarios cargados correctamente.";
@@ -794,6 +774,8 @@ function renderAdminUsers() {
const suspended = user.banned_until &&
new Date(user.banned_until).getTime() > Date.now();

    const isProtected = user.role === "owner";

const registered = user.created_at
? new Date(user.created_at).toLocaleDateString("es-MX")
: "No disponible";
@@ -804,18 +786,127 @@ function renderAdminUsers() {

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

  $("adminMsg").textContent = "";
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
