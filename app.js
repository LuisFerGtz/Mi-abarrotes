async function loadAdminUsers() {
  if (!currentUser) return;

  $("adminMsg").textContent = "Verificando permisos...";
  $("navAdmin")?.classList.add("hidden");

  const { data, error } = await supabase.functions.invoke(
    "admin-panel",
    {
      body: { action: "list_users" }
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

    $("navAdmin")?.classList.add("hidden");

    console.error("Detalle del error:", error);
    return;
  }

  isOwner = true;
  adminUsers = data.users || [];

  $("navAdmin")?.classList.remove("hidden");

  $("adminCount").textContent =
    `${adminUsers.length} usuario(s) registrado(s)`;

  renderAdminUsers();

  $("adminMsg").textContent = "Usuarios cargados correctamente.";
}
