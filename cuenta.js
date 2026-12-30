// Cuenta e historial. La clave publishable puede ir en la web: los datos los protege RLS.
const db = window.supabase.createClient(
  'https://tlfpiqifxcydhiaenqrc.supabase.co',
  'sb_publishable_RyjHm4m6Agn_UUvgDxsijw_w6nxiiEG');
let usuario = null, sesion = null, pendientes = [];
const aviso = t => $('avisoCuenta').textContent = t;

db.auth.onAuthStateChange((_, s) => {
  usuario = s?.user ?? null;
  $('acceso').hidden = !!usuario;
  $('privado').hidden = !usuario;
  if (usuario) setTimeout(historial, 0);
  else $('lista').replaceChildren();
});

async function entrar(registro) {
  const datos = { email: $('correo').value.trim(), password: $('clave').value };
  const { data, error } = registro
    ? await db.auth.signUp(datos) : await db.auth.signInWithPassword(datos);
  if (error) return aviso(error.message);
  $('clave').value = '';
  aviso(registro && !data.session ? 'Revisa tu correo para confirmar la cuenta.' : '');
}
$('entrar').onclick = () => entrar(false);
$('crear').onclick = () => entrar(true);
$('salir').onclick = () => db.auth.signOut();

async function historial() {
  const { data, error } = await db.from('sesiones').select('*')
    .order('inicio', { ascending: false }).limit(20);
  if (error) return aviso('No se pudo leer el historial: ' + error.message);
  $('lista').replaceChildren(...data.map(f => {
    const li = document.createElement('li');
    li.textContent = `${new Date(f.inicio).toLocaleString('es-HN')}: ${Number(f.km).toFixed(2)} km en ` +
      `${Math.floor(f.segundos / 60)} min ${f.segundos % 60} s (máx. ${f.vel_max} km/h, ${f.inc_max} %)`;
    return li;
  }));
}

async function guardar() {
  while (usuario && pendientes.length) {
    const fila = pendientes.find(p => p.usuario === usuario.id);
    if (!fila) return;
    const { error } = await db.from('sesiones').insert(fila);
    if (error) return aviso('Sesión sin guardar (no cierres la página): ' + error.message);
    pendientes.splice(pendientes.indexOf(fila), 1);
    aviso('Sesión guardada.');
    await historial();
  }
}
$('reintentar').onclick = guardar;

// Cada segundo mira lo que reporta la caminadora y arma la sesión
let antes = Date.now();
setInterval(() => {
  const ahora = Date.now(), dt = (ahora - antes) / 1000; antes = ahora;
  const vel = $('parar').disabled ? 0 : Number($('vel').textContent);
  if (vel > 0) {
    if (!sesion) {
      if (!usuario) return;
      sesion = { usuario: usuario.id, inicio: new Date().toISOString(), segundos: 0, km: 0, vel_max: 0, inc_max: 0 };
    }
    sesion.segundos += dt;
    sesion.km += vel * dt / 3600;
    sesion.vel_max = Math.max(sesion.vel_max, vel);
    sesion.inc_max = Math.max(sesion.inc_max, Number($('inc').textContent));
  } else if (sesion) {
    const s = sesion; sesion = null;
    s.segundos = Math.round(s.segundos); s.km = Number(s.km.toFixed(3));
    if (s.segundos > 0) { pendientes.push(s); guardar(); }
  }
}, 1000);
