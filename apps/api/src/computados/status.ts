import { esFechaIsoValida, hoyEnMexico } from "@mexicoapi/core";
import { metaInterna } from "../cargas.js";
import { nombreDeError } from "../registro.js";
import { CACHE_STATUS, respuestaJson } from "../respuestas.js";
import type { Contexto } from "../rutas.js";

/** Lo que cada corrida de datos deja en KV bajo `estado:<dataset>`, ya revisado. */
interface EstadoCorrida {
  readonly last_attempt: string;
  readonly last_success: string | null;
}

const RESULTADOS: ReadonlySet<unknown> = new Set([
  "sin_cambios",
  "actualizado",
  "requiere_revision",
  "error",
]);

// Instante UTC con segundos y `Z`, como lo escribe toISOString(). La validación es más
// estricta que el contrato a propósito: lo que no la cumple se toma como sin registro en vez de
// publicarse.
const INSTANTE = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z$/;

function esInstante(valor: unknown): valor is string {
  if (typeof valor !== "string") return false;
  const fecha = INSTANTE.exec(valor)?.[1];
  return fecha !== undefined && esFechaIsoValida(fecha);
}

function aEstadoCorrida(valor: unknown): EstadoCorrida | null {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return null;
  const { last_attempt, last_success, last_result } = valor as Record<string, unknown>;
  if (!esInstante(last_attempt)) return null;
  if (last_success !== null && !esInstante(last_success)) return null;
  if (!RESULTADOS.has(last_result)) return null;
  return Object.freeze({ last_attempt, last_success });
}

const MEMORIA_MS = 60_000;
const MS_POR_HORA = 3_600_000;

// Memoria por isolate: dataset → lectura revisada (null si no había valor o no tenía forma).
// Una falla de KV no se recuerda: deja un aviso en el registro y el dataset queda unknown.
const memoria = new Map<string, { corrida: EstadoCorrida | null; hasta: number }>();

async function leerCorrida(
  kv: KVNamespace,
  dataset: string,
  ahora: number,
): Promise<EstadoCorrida | null> {
  const guardada = memoria.get(dataset);
  if (guardada !== undefined && ahora < guardada.hasta) return guardada.corrida;
  let corrida: EstadoCorrida | null;
  try {
    corrida = aEstadoCorrida(await kv.get(`estado:${dataset}`, { type: "json", cacheTtl: 60 }));
  } catch (error) {
    console.warn(
      `mexicoapi: aviso: KV no respondió el estado de ${dataset} (${nombreDeError(error)}); queda unknown`,
    );
    return null;
  }
  memoria.set(dataset, { corrida, hasta: ahora + MEMORIA_MS });
  return corrida;
}

const MS_POR_DIA = 24 * MS_POR_HORA;

/**
 * Días que puede llevar de atraso el último dato de una serie, según cómo publica su fuente. El
 * FIX sale cada día hábil y el hueco normal más largo (jueves y viernes santos con su fin de
 * semana) no llega a 7. Las UDIS se publican por adelantado: solo se da un día para cargarlas.
 */
const ATRASO_MAXIMO: ReadonlyMap<string, number> = new Map([
  ["tipo-cambio.fix", 7],
  ["udis", 1],
]);

/** Si el último dato de la serie ya es viejo hoy (Ciudad de México), aunque el bot siga corriendo. */
function datoViejo(dataset: string, hasta: string | undefined, ahora: number): boolean {
  const maximo = ATRASO_MAXIMO.get(dataset);
  if (maximo === undefined || hasta === undefined) return false;
  const hoy = Date.parse(hoyEnMexico(new Date(ahora)));
  return hoy - Date.parse(hasta) > maximo * MS_POR_DIA;
}

function estadoDe(
  corrida: EstadoCorrida | null,
  frescuraHoras: number,
  viejo: boolean,
  ahora: number,
): "ok" | "stale" | "unknown" {
  if (corrida === null) return "unknown";
  if (corrida.last_success === null || viejo) return "stale";
  return ahora - Date.parse(corrida.last_success) > frescuraHoras * MS_POR_HORA ? "stale" : "ok";
}

/**
 * `GET /v1/status`: datos del build (meta interno, con la cobertura de las series) más la última
 * corrida de cada dataset (KV).
 */
export async function status(c: Contexto): Promise<Response> {
  const { datasets } = await metaInterna(c.entorno);
  const ahora = (c.opciones.ahora?.() ?? new Date()).getTime();
  const kv = c.entorno.ESTADO;
  // Los ids son únicos: nunca hay empate.
  const entradas = Object.entries(datasets).sort(([a], [b]) => (a < b ? -1 : 1));
  const data = await Promise.all(
    entradas.map(async ([id, d]) => {
      const corrida = kv === undefined ? null : await leerCorrida(kv, id, ahora);
      return {
        dataset: id,
        as_of: d.meta.as_of,
        records: d.records,
        data_sha256: d.data_sha256,
        // Solo las series la tienen: primera y última fecha de lo publicado.
        ...(d.cobertura === undefined
          ? {}
          : { cobertura: { desde: d.cobertura.desde, hasta: d.cobertura.hasta } }),
        status: estadoDe(
          corrida,
          d.frescura_horas,
          datoViejo(id, d.cobertura?.hasta, ahora),
          ahora,
        ),
        last_attempt: corrida?.last_attempt ?? null,
        last_success: corrida?.last_success ?? null,
        frescura_horas: d.frescura_horas,
      };
    }),
  );
  return respuestaJson({ data }, { cache: CACHE_STATUS });
}

/** Para pruebas: olvida las lecturas de KV. */
export function reiniciarMemoriaStatus(): void {
  memoria.clear();
}
