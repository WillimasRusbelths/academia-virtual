// Perfil "realista" de matrícula: módulo puro, sin APIs de Node, importable desde k6 y Node.
// Llegada escalonada al abrir la matrícula (40 % / 35 % / 25 % en 0-2, 2-5 y 5-10 min de 10)
// y después permanencia de todos activos con pausas humanas.

export const scenarios = ['estres', 'realista'];
export function scenarioName(raw) {
  const value = raw === undefined || raw === '' ? 'estres' : raw;
  if (!scenarios.includes(value)) throw new Error('Escenario no permitido.');
  return value;
}

/** Fracción acumulada de alumnos y fracción del tiempo de llegada en que se alcanza. */
export const TRANCHES = Object.freeze([[0, 0], [0.40, 0.2], [0.75, 0.5], [1, 1]]);
/** Ventana en la que un alumno cuenta como activo: pausa máxima de 60 s + 15 s de margen. */
export const ACTIVE_WINDOW_MS = 75_000;
/** Pausas en segundos [mín, máx] de cada paso del alumno simulado. */
export const PAUSES = Object.freeze({ afterLogin: [2, 5], readOffer: [10, 30], browse: [5, 15],
  reviewPreview: [5, 15], afterReplay: [2, 5], revisit: [30, 60] });

/** 10 + 10 min desde 500 alumnos; en ensayos pequeños 1 + 2 min para no esperar 20 min. */
export function schedule(count) {
  if (!Number.isInteger(count) || count < 1) throw new Error('Poblacion invalida.');
  return count >= 500 ? { arrivalSeconds: 600, holdSeconds: 600 } : { arrivalSeconds: 60, holdSeconds: 120 };
}

/** Segundo de llegada del alumno `index` (0..count-1), interpolando los tramos. */
export function arrivalAt(index, count, arrivalSeconds) {
  if (!Number.isInteger(index) || index < 0 || index >= count) throw new Error('Indice fuera de rango.');
  const share = (index + 0.5) / count;
  for (let i = 1; i < TRANCHES.length; i++) {
    const [users, time] = TRANCHES[i], [previousUsers, previousTime] = TRANCHES[i - 1];
    if (share <= users) return arrivalSeconds * (previousTime + (share - previousUsers) / (users - previousUsers) * (time - previousTime));
  }
  return arrivalSeconds;
}

/** Pausa uniforme dentro de [mín, máx]; `random` inyectable para pruebas. */
export function pause([min, max], random = Math.random) {
  return min + random() * (max - min);
}
