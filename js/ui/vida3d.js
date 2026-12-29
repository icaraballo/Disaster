// v20: la vida del pueblo en el mapa 3D: el humo de las chimeneas, el resplandor de las ventanas al caer la tarde,
// la hoguera de la plaza y los banderines. Sólo dibuja: quién tiene luz o sale a la plaza lo dice js/vecinos.js.
export function crearVida(THREE, escena, modelos) {
  const { malla, mat, cil, cono, esfera, caja } = modelos;
  const grupo = new THREE.Group(); escena.add(grupo);
  const matHumo = new THREE.MeshBasicMaterial({ color: 0xF4F1EA, transparent: true, opacity: 0.55, depthWrite: false });
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,205,120,1)'); g.addColorStop(0.35, 'rgba(255,180,80,.45)'); g.addColorStop(1, 'rgba(255,160,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  // la luz de las ventanas, derramada por el suelo alrededor de la casa
  const matLuz = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const charco = new THREE.PlaneGeometry(1.7, 1.7); charco.rotateX(-Math.PI / 2);
  const matFuego = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
  const brillo = (m, x, y, z, s) => { const q = new THREE.Sprite(m); q.position.set(x, y, z); q.scale.set(s, s, 1); q.renderOrder = 5; q.raycast = () => {}; grupo.add(q); return q; };
  // (la luz existe siempre, a 0: encenderla y apagarla de verdad obligaría a rehacer todos los materiales)
  const luz = new THREE.PointLight(0xFF9A4A, 0, 3.2, 1.4); escena.add(luz);
  let humos = [], llamas = [], hora = 0, horaVista = 0, clave = '', fuego = false;

  // casas: [{x, y, z, luz, humo: {x, y, z} | null}]; plaza: {x, y, z, hoguera, banderines} | null
  function sincronizar(casas, plaza, h) {
    hora = h;
    const k = JSON.stringify([casas, plaza]); if (k === clave) return;
    clave = k; grupo.clear(); humos = []; llamas = []; fuego = false;
    casas.forEach((c, n) => {
      if (c.luz) { const q = new THREE.Mesh(charco, matLuz); q.position.set(c.x, c.y + 0.012, c.z); q.renderOrder = 1; q.raycast = () => {}; grupo.add(q); }
      if (c.humo) for (let j = 0; j < 4; j++) {
        const o = new THREE.Mesh(esfera(0.075, 6, 5), matHumo); o.raycast = () => {}; grupo.add(o);
        humos.push({ o, x: c.humo.x, y: c.humo.y, z: c.humo.z, fase: j / 4 + n * 0.37 });
      }
    });
    if (!plaza) return;
    if (plaza.hoguera) {
      fuego = true;
      for (let j = 0; j < 3; j++) grupo.add(malla(cil(0.022, 0.022, 0.2, 5), mat(0x5A4027), plaza.x, plaza.y + 0.03, plaza.z, { rz: Math.PI / 2, ry: j * Math.PI / 3 }));
      [[0, 0, 0xFF7A2A, 1], [0.03, 0.02, 0xFFC24A, 0.7], [-0.03, -0.01, 0xFFD87A, 0.55]].forEach(([dx, dz, color, s]) => {
        const o = new THREE.Mesh(cono(0.065, 0.2, 5), new THREE.MeshBasicMaterial({ color })); o.position.set(plaza.x + dx, plaza.y + 0.13 * s + 0.02, plaza.z + dz); o.scale.setScalar(s); o.userData.s = s;
        o.raycast = () => {}; grupo.add(o); llamas.push(o);
      });
      brillo(matFuego, plaza.x, plaza.y + 0.15, plaza.z, 1.05);
      luz.position.set(plaza.x, plaza.y + 0.5, plaza.z);
    }
    if (plaza.banderines) {
      const z = plaza.z - 0.44, y0 = plaza.y + 0.62, colores = [0xC2531F, 0xF1E6CE, 0x2F6B9A, 0xE8B730, 0x4E7A4F, 0xF1E6CE, 0xC2531F];
      [-0.46, 0.46].forEach(dx => grupo.add(malla(cil(0.014, 0.018, 0.64, 5), mat(0x6B5B45), plaza.x + dx, plaza.y + 0.32, z)));
      colores.forEach((c, j) => {
        const p = (j + 0.5) / colores.length, y = y0 - 0.16 * Math.sin(Math.PI * p);
        grupo.add(malla(cono(0.055, 0.11, 3), mat(c), plaza.x - 0.46 + 0.92 * p, y - 0.05, z, { rx: Math.PI, sz: 0.25, sx: 1, sy: 1, sombra: false }));
      });
      for (let j = 0; j < 8; j++) {
        const a = j / 8, b = (j + 1) / 8, ya = y0 - 0.16 * Math.sin(Math.PI * a), yb = y0 - 0.16 * Math.sin(Math.PI * b);
        grupo.add(malla(caja(0.125, 0.012, 0.012), mat(0x6B5B45), plaza.x - 0.46 + 0.92 * (a + b) / 2, (ya + yb) / 2, z, { rz: Math.atan2(yb - ya, 0.115), sombra: false }));
      }
    }
  }
  function actualizar(dt, t, impacto) {
    grupo.visible = !impacto;
    horaVista += ((impacto ? 0 : hora) - horaVista) * Math.min(1, dt * 1.6);
    matLuz.opacity = 0.8 * horaVista * horaVista;
    const parpadeo = 1 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17.3) * 0.06;
    matFuego.opacity = 0.5 * parpadeo; luz.intensity = fuego && !impacto ? 1.5 * horaVista * parpadeo : 0;
    humos.forEach(q => {
      const p = (t * 0.22 + q.fase) % 1;
      q.o.position.set(q.x + p * 0.22 + Math.sin(t + q.fase * 9) * 0.02, q.y + p * 0.62, q.z - p * 0.06);
      q.o.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * Math.min(1, p * 1.05)) * (0.55 + p)));
    });
    llamas.forEach((o, i) => { o.scale.y = o.userData.s * (0.9 + Math.sin(t * 13 + i * 2) * 0.22); });
  }
  return { sincronizar, actualizar, viva: () => humos.length > 0 || llamas.length > 0 };
}
