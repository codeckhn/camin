const uuid = n => `0000${n}-1412-efde-1523-785feabcd123`;
const VEL_MAX = 8, INC_MAX = 10;           // límites de prueba; súbelos con cuidado
const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
let escribir, listo = false, metaV = 1, metaI = 0;
let pedido = {};                           // órdenes pendientes

const enviar = bytes => {
  const d = new Uint8Array(bytes);
  return escribir.properties.writeWithoutResponse
    ? escribir.writeValueWithoutResponse(d) : escribir.writeValueWithResponse(d);
};

// tipo 1 = velocidad, 2 = inclinación; valor en centésimas, byte bajo primero
async function fijar(tipo, valor) {
  const n = Math.round(valor * 100), bajo = n & 255, alto = n >> 8;
  const t = [0xff,0x0d,0x02,0x04,0x02,0x09,0x04,0x09,0x02,0x01,tipo,bajo,alto,0,0,0,0,0,0,0];
  t[14] = (bajo + alto + (tipo === 1 ? 0x11 : 0x12)) & 255;
  await enviar([0xfe,0x02,0x0d,0x02]);
  await enviar(t);
}

function pintar(txt) {
  if (txt) $('estado').textContent = txt;
  $('metaV').textContent = metaV.toFixed(1);
  $('metaI').textContent = metaI;
  $('parar').disabled = !listo;
  $('iniciar').disabled = !listo || !$('llave').checked;
}

function leer(e) {
  const d = e.target.value;
  if (d.byteLength !== 20 || d.getUint8(0) !== 0 || d.getUint8(1) !== 0x12 ||
      d.getUint8(2) !== 1 || d.getUint8(3) !== 4 || d.getUint8(4) !== 2 || d.getUint8(5) !== 0x2e) return;
  $('vel').textContent = (d.getUint16(10, true) / 100).toFixed(1);
  $('inc').textContent = d.getInt16(12, true) / 100;
}

// Un solo bucle escribe todo, para que las tramas no se mezclen
async function bucle() {
  for (let paso = 0; listo; paso = (paso + 1) % 6) {
    await enviar(SONDEO[paso]);
    if (paso === 2) {
      if (pedido.inc) { pedido.inc = false; await fijar(2, metaI); }
      if (pedido.vel) { pedido.vel = false; await fijar(1, metaV); }
    }
    if (paso === 5) {
      if (pedido.iniciar) {
        pedido.iniciar = false;
        for (const t of ARRANQUE) { if (pedido.parar) break; await enviar(t); await espera(100); }
      }
      if (pedido.parar) { pedido = {}; await fijar(1, 0); }
    }
    await espera(200);
  }
}

function perdido(msg) {
  listo = false; pedido = {};
  pintar(msg + ' Si la banda se mueve, quita la llave de seguridad.');
}

$('conectar').onclick = async () => {
  try {
    const equipo = await navigator.bluetooth.requestDevice({
      filters: [{ services: [uuid('1533')] }, { namePrefix: 'I_TL' }],
      optionalServices: [uuid('1533')] });
    equipo.ongattserverdisconnected = () => perdido('Desconectada.');
    pintar('Conectando…');
    const gatt = await equipo.gatt.connect();
    const servicio = await gatt.getPrimaryService(uuid('1533'));
    escribir = await servicio.getCharacteristic(uuid('1534'));
    const avisos = await servicio.getCharacteristic(uuid('1535'));
    avisos.addEventListener('characteristicvaluechanged', leer);
    await avisos.startNotifications();
    for (const t of INIT) { await enviar(t); await espera(400); }
    listo = true; pedido = {};
    pintar('Conectada a ' + equipo.name);
    bucle().catch(e => perdido('Error: ' + e.message + '.'));
  } catch (e) { perdido('No se pudo conectar: ' + e.message + '.'); }
};

document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
  metaV = Math.min(VEL_MAX, Math.max(1, metaV + Number(b.dataset.v)));
  if (listo) pedido.vel = true;
  pintar();
});
document.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
  metaI = Math.min(INC_MAX, Math.max(0, metaI + Number(b.dataset.i)));
  if (listo) pedido.inc = true;
  pintar();
});
$('llave').onchange = () => pintar();
$('iniciar').onclick = () => { metaV = 1; pedido = { iniciar: true }; pintar(); };
$('parar').onclick = () => { metaV = 1; pedido = { parar: true }; pintar(); };
