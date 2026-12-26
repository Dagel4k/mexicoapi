# mexicoapi

Este README sigue a `main`; lo marcado «desde 0.2.0» no está en la 0.1.0 de npm, cuyo README se ve en [npm](https://www.npmjs.com/package/mexicoapi/v/0.1.0).

Validadores, reglas y datos oficiales de México para JavaScript y TypeScript: CLABE, RFC, CURP y NSS; días hábiles de la LFT, la CNBV y el SAT; tipo de cambio FIX, UDIS, UMA, salario mínimo y tarifas de ISR; estados, municipios y bancos. Incluye el cliente de la API de [MéxicoAPI](https://github.com/Dagel4k/mexicoapi), que usa los datos del paquete si la API no responde, y una herramienta para descargar en tu equipo el catálogo de códigos postales de Correos de México.

- Sin dependencias. ESM con tipos incluidos.
- Funciona sin red: los datos vienen dentro del paquete y cada uno dice su fuente oficial.
- Cada entrada se carga por separado: quien solo valida una CLABE no carga los municipios.

La API pública de MéxicoAPI está en https://mexicoapi.dagel4k.workers.dev (`URL_API`): el cliente la usa si no le das otra `base`, y solo para los datos que caducan. Con `offline: true` no usa la red. Todo lo demás funciona sin ella.

## Instalación

```bash
npm install mexicoapi
```

También con `pnpm add mexicoapi`, `yarn add mexicoapi` o `bun add mexicoapi`. En Node pide la versión 22.13 o posterior.

## Entradas

| Entrada | Qué trae | Dónde corre |
| --- | --- | --- |
| `mexicoapi` | Validadores y reglas: CLABE, RFC, CURP, NSS, días hábiles, FIX y UDIS sobre una serie; `hoyEnMexico` (desde 0.2.0); las reglas de la API entre parámetros (`revisarTipoPlazo`, `revisarFix`), los catálogos de los calendarios (`AUTORIDADES`, `TIPOS_PLAZO`, `TIPOS_DIA_CURADO`, `NOMBRE_AUTORIDAD`), `normalizarClabe` y `aUnaLinea` | Universal |
| `mexicoapi/datos` | Estados, municipios y bancos | Universal |
| `mexicoapi/datos/fix` | Serie del tipo de cambio FIX | Universal |
| `mexicoapi/datos/udis` | Serie de las UDIS | Universal |
| `mexicoapi/datos/calendarios` | Calendarios de días inhábiles de la CNBV y el SAT | Universal |
| `mexicoapi/datos/constantes` | UMA, salario mínimo y tarifas de ISR | Universal |
| `mexicoapi/cliente` | Cliente de la API con respaldo en los datos del paquete; el catálogo de problemas de la API (`PROBLEMAS`), `URL_API`, `URL_DOCS`, `URL_PROBLEMAS`, `URL_REPOSITORIO` y `DIAS_DATOS_RECIENTES` | Universal |
| `mexicoapi/sepomex` | Catálogo de códigos postales descargado en tu equipo | Node |
| `mexicoapi` (binario) | CLI | Node |

Universal quiere decir que no usa módulos de Node: corre en Node, en el navegador con un bundler, en Cloudflare Workers, Deno y Bun.

## Validadores

```ts
import { validarClabe, validarCurp, validarNss, validarRfc } from "mexicoapi";
import { catalogoClabe } from "mexicoapi/datos";

const bancos = catalogoClabe(); // guárdalo si vas a validar muchas
const r = validarClabe("002010077777777771", { bancos });
r.valido; // true
r.banco_revisado; // true (desde 0.2.0)
r.detalle?.banco; // { codigo: "002", nombre_corto: "BANAMEX", activo: true }
r.detalle?.cuenta; // "07777777777"

validarRfc("XAXX010101000").detalle?.tipo; // "generico"
validarCurp("HEGG560427MVZRRL04").valido; // true
validarNss("12345678903").valido; // true
```

Cada validador devuelve `{ valor, valido, formato_valido, digito_verificador_valido, errores, nota, detalle }`; la CLABE agrega `banco_revisado` (desde 0.2.0). `errores` dice qué falló (`longitud`, `caracteres`, `banco`, `digito_verificador`...). `nota` dice qué revisa cada uno (desde 0.2.0; en la 0.1.0 es una nota común): ninguno confirma que la cuenta, el RFC, la CURP o el NSS existan ante el banco, el SAT, RENAPO o el IMSS.

En el RFC, un dígito verificador que no coincide aparece en `errores` como `digito_verificador`, pero no invalida el resultado: `valido` es igual a `formato_valido`, porque cerca del 1.5 % de los RFC en uso tienen un dígito inválido y rechazar uno real es peor. Si necesitas exigirlo, revisa `digito_verificador_valido`:

```ts
validarRfc("XAXX010101001");
// { valido: true, formato_valido: true, digito_verificador_valido: false, errores: ["digito_verificador"], ... }
```

En la CLABE, la CURP y el NSS, un dígito que no coincide sí hace `valido: false`.

Con el catálogo, un código de banco que no existe es un error de formato (`banco`). Un banco dado de baja sigue dando una CLABE válida, con `activo: false`. Es el mismo resultado que dan la API, la CLI, el MCP y `api.clabe()` del cliente.

Sin el catálogo no se revisa que el banco exista: una CLABE con un banco que no existe y el dígito de control correcto sale válida, con `banco_revisado: false` (desde 0.2.0) y una nota que lo dice. Úsalo así solo si ya revisaste el banco por tu cuenta:

```ts
validarClabe("999010077777777774");
// { valido: true, banco_revisado: false, nota: "Valida formato y dígito de control, sin revisar que el banco exista...", ... }
validarClabe("999010077777777774", { bancos }).errores; // ["banco"]
```

## Días hábiles

La LFT se calcula por regla y viene en la entrada principal: sábados, domingos y los días de descanso obligatorio del artículo 74. No incluye los festivos del calendario oficial ni los días en que las autoridades laborales suspenden labores (artículo 715), y cada resultado lo dice en `advertencias`:

```ts
import { calendarioLft, sumarDiasHabiles } from "mexicoapi";

const r = sumarDiasHabiles({ calendario: calendarioLft(), desde: "2026-11-13", dias: 3 });
r.resultado; // "2026-11-19": salta el lunes 16 de noviembre
r.inhabiles_saltados; // [{ fecha: "2026-11-16", motivo: "Tercer lunes de noviembre...", tipo: "descanso", fuente }]
r.advertencias; // ["Solo descuenta sábados, domingos y los días de descanso obligatorio del art. 74 de la LFT; ..."]
r.avisos; // [{ codigo: "lft-art-715", texto: "Solo descuenta sábados, domingos y ..." }] (desde 0.2.0)
```

`avisos` (desde 0.2.0) son las mismas advertencias, en el mismo orden, cada una con un código estable: para decidir en un programa sin leer el texto, que puede cambiar de redacción. Los códigos y qué hacer con cada uno están en [la guía de la API](https://github.com/Dagel4k/mexicoapi/blob/main/docs/api/README.md#avisos).

`desde` no se cuenta: en un plazo que corre desde una notificación, es el día en que surte efectos, no el día en que se hizo.

Si conoces los días que cierra el tribunal o el centro de conciliación (sus vacaciones, sus suspensiones), arma un calendario con ellos y los de la LFT:

```ts
import { crearCalendario, diasDescansoLft, FUENTE_LFT_715, sumarDiasHabiles } from "mexicoapi";

// Las vacaciones de diciembre del tribunal, con el acuerdo que las publica.
const acuerdo = { nombre: "Acuerdo del pleno del tribunal", url: "https://tribunal.example/acuerdo" };
const vacaciones = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]
  .map((fecha) => ({ fecha, motivo: "Vacaciones del tribunal", tipo: "vacaciones" as const, fuente: acuerdo }));
const tribunal = crearCalendario({
  autoridad: "lft",
  cobertura: { desde: "2026-01-01", hasta: "2027-12-31" },
  dias: [...diasDescansoLft(2026), ...diasDescansoLft(2027), ...vacaciones],
  fuenteFinDeSemana: FUENTE_LFT_715,
});
sumarDiasHabiles({ calendario: tribunal, desde: "2026-12-18", dias: 1 }).resultado;
// "2027-01-04": salta las vacaciones, el 25 de diciembre y el 1 de enero. Con calendarioLft(), "2026-12-21".
```

La cobertura debe incluir el resultado: fuera de ella, `CalendarioIncompletoError`. Este calendario no trae el aviso del art. 715 de `calendarioLft()`, porque los días del tribunal ya están en él.

Con parámetros inválidos lanza `RangeError`. Fuera de la cobertura del calendario lanza `CalendarioIncompletoError` (`tipo: "calendario-incompleto"`) y, si el resultado pasaría del año 9999, `FechaFueraDeRangoError` (`tipo: "fecha-fuera-de-rango"`); las consultas de FIX y UDIS lanzan `SerieIncompletaError` (`tipo: "serie-incompleta"`). Compara `error.tipo` (y `error.name`), como en `MexicoApiError`, en vez de `instanceof`, que falla si el proyecto tiene dos copias del paquete. Los dos pueden traer `tipo: "calendario-incompleto"` con otra forma: un `CalendarioIncompletoError` del núcleo (`name: "CalendarioIncompletoError"`) lleva `autoridad`, `fecha`, `cobertura` y `detalle` en el propio error; un `MexicoApiError` (`name: "MexicoApiError"`) los lleva en `error.problema`, el problem+json de la API.

Los calendarios de la CNBV y el SAT están en `mexicoapi/datos/calendarios`. El de la CNBV (el calendario bancario) y las vacaciones del SAT se transcriben del DOF; los días del artículo 12 del CFF se calculan por regla de 2026 a 2100. Con el SAT el tipo de plazo es obligatorio: en `declaraciones_pagos` sus vacaciones cuentan como hábiles (CFF, artículo 12) y en `general` no.

```ts
import { sumarDiasHabiles } from "mexicoapi";
import { calendario, calendarioCurado } from "mexicoapi/datos/calendarios";

sumarDiasHabiles({ calendario: calendario("cnbv"), desde: "2026-04-01", dias: 1 }).resultado;
// "2026-04-06": jueves y viernes santos no abren los bancos

const desde = "2026-07-17";
sumarDiasHabiles({ calendario: calendario("sat", "general"), desde, dias: 3 }).resultado;
// "2026-08-05"
sumarDiasHabiles({ calendario: calendario("sat", "declaraciones_pagos"), desde, dias: 3 }).resultado;
// "2026-07-22"

calendario("sat"); // TypeError: Con autoridad=sat falta tipoPlazo: ...

const sat = calendarioCurado("sat");
[...sat.plazos.keys()]; // ["general", "declaraciones_pagos"]
sat.plazos.get("general")?.cobertura; // { desde: "2026-01-01", hasta: "..." }
```

`calendarioCurado(autoridad).plazos` es un `ReadonlyMap`: cada plazo trae su `cobertura`, su `calendario` y, si aplica, un `respaldo`. Fuera de la cobertura, `sumarDiasHabiles` lanza `CalendarioIncompletoError`. Con `permitirIncompleto: true` calcula de todos modos, como la API: en el SAT con `general`, después de las vacaciones publicadas sigue con el `respaldo` del plazo (desde 0.2.0), que descuenta los días del art. 12, y avisa que pueden faltar vacaciones (del 29 de enero de 2027, 1 día hábil da el 2 de febrero, no el 1). Más allá de lo que se sabe solo descuenta fines de semana y lo dice en `advertencias`, con lo que puede faltar (en el SAT, los días del art. 12 y las vacaciones; en la CNBV, los cierres bancarios).

El cliente (`crearCliente`, también sin red) da las mismas advertencias que la API, además de las del calendario: con `declaraciones_pagos`, la de la prórroga del quinto párrafo del artículo 12 si el resultado cae en viernes, en vacaciones del SAT o en un día de cierre bancario, que `resultado` no aplica, y (desde 0.2.0) otra si cae fuera de las vacaciones publicadas del SAT (después de la última o antes de la primera): ese día podría ser de vacaciones. Para plazos del SAT de declaraciones y pagos, usa el cliente.

## Tipo de cambio FIX y UDIS

El FIX que aplica a un pago de hoy (CFF, artículo 20), con el cliente:

```ts
import { hoyEnMexico } from "mexicoapi"; // desde 0.2.0
import { crearCliente } from "mexicoapi/cliente";

const api = crearCliente(); // o crearCliente({ offline: true }), sin red
const { data, advertencias } = await api.fixParaOperacion(hoyEnMexico());
data.valor; // pesos por dólar, con 4 decimales: "18.4250"
data.fecha_publicacion; // la publicación en el DOF que aplica: la última antes de hoy
```

Las fechas de la API, del paquete y del servidor MCP son días de la Ciudad de México (America/Mexico_City). `hoyEnMexico()` (desde 0.2.0) da la fecha de hoy en esa zona (`hoyEnMexico(fecha)` para otro momento). Si tu servidor está en UTC, `new Date().toISOString().slice(0, 10)` da el día siguiente de las 18:00 a las 24:00 de la Ciudad de México: un pago del lunes 19 de octubre de 2026 a las 19:00 se consultaría como del martes 20 y, ya cargado el FIX del lunes, daría ese en lugar del publicado el viernes 16, que es el que aplica. Sin el paquete, o con la 0.1.0, lo mismo es `new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date())`.

Las series viajan en `mexicoapi/datos/fix` y `mexicoapi/datos/udis`; las reglas, en la entrada principal. Cada consulta da `{ tipo: "encontrado", registro }`, `{ tipo: "sin_dato" }` (ese día no hubo publicación) o `{ tipo: "no_disponible" }` (el paquete todavía no tiene el dato).

```ts
import { fixParaOperacion, fixPublicado, udiDeFecha } from "mexicoapi";
import { feriadoBancario } from "mexicoapi/datos/calendarios";
import * as fix from "mexicoapi/datos/fix";
import * as udis from "mexicoapi/datos/udis";

// FIX que aplica a una operación según el CFF, artículo 20: el publicado el día anterior.
const r = fixParaOperacion(fix.serie, fix.tramo, fix.cobertura, "2026-10-13", {
  sinPublicacion: feriadoBancario,
});
if (r.tipo === "encontrado") r.registro; // { fecha_publicacion: "2026-10-12", valor: "18.4163" }

fixPublicado(fix.serie, fix.tramo, fix.cobertura, "2026-10-12");
udiDeFecha(udis.serie, udis.tramo, udis.cobertura, "2026-10-01");
fix.cobertura; // primera y última publicación que trae el paquete
```

`feriadoBancario` le dice a la regla qué días entre semana no publica el DOF el FIX (los de descanso de la CNBV). Sin esa opción solo cuentan sábados y domingos, y un feriado después del último dato da `no_disponible`. El tipo de las opciones es `OpcionesFix`, de `mexicoapi`.

## UMA, salario mínimo e ISR

```ts
import { salarioMinimo, tarifaIsr, uma, umaVigente } from "mexicoapi/datos/constantes";

uma(2026)?.diaria; // "117.31"
umaVigente("2027-01-15")?.anio; // 2026: cada UMA rige del 1 de febrero al 31 de enero
salarioMinimo(2026); // [{ zona: "general", diario: "315.04", ... }, { zona: "zlfn", ... }]
tarifaIsr("mensual", 2026)?.tramos;
```

Los importes son texto con sus decimales, como los publica el DOF, para no perder centavos con `number`.

## Estados, municipios y bancos

```ts
import { banco, bancos, buscarMunicipio, estado, estados, meta, municipio, municipios } from "mexicoapi/datos";

estado("25")?.nombre; // "Sinaloa"
municipio("25006")?.nombre; // "Culiacán"
municipios("25").length; // municipios de Sinaloa
buscarMunicipio("culiacan"); // sin distinguir mayúsculas ni acentos
banco("002")?.nombre_corto; // "BANAMEX"
bancos({ activos: true });
meta.bancos.as_of; // fecha del último cambio en la fuente
```

Los registros y las listas están congelados. Cada dataset trae su `meta` con la fuente, su licencia y `as_of`.

## Cliente de la API

```ts
import { crearCliente, MexicoApiError } from "mexicoapi/cliente";

const api = crearCliente({ cache: true }); // sin base: la API pública, URL_API

const { data, meta, origen, advertencias } = await api.diasHabiles({
  autoridad: "lft",
  desde: "2026-12-22",
  dias: 5,
});
data.resultado; // "2026-12-30": salta el 25 de diciembre
origen; // "api", o "paquete" si la API no respondió
advertencias; // ["Solo descuenta sábados, domingos y los días de descanso obligatorio del art. 74 de la LFT; ..."]
```

`advertencias` trae todo lo que hay que decirle a quien usa el resultado: primero las del cliente (la API no respondió y salió del paquete, los datos del paquete son viejos) y después las del cálculo (calendario incompleto, el art. 715 de la LFT, la prórroga del art. 12 del CFF), sin repetidos (desde 0.2.0; antes solo venían en `data.advertencias`). Las del cálculo siguen también en `data.advertencias`, como las da la API. Muéstralas junto al resultado.

`avisos` (desde 0.2.0) trae las mismas advertencias, en el mismo orden, como `{ codigo, texto }`, y `data.avisos` las del cálculo. Para decidir en un programa usa `codigo`, que no cambia aunque cambie el texto:

```ts
const { avisos } = await api.diasHabiles({ autoridad: "lft", desde: "2026-12-22", dias: 5 });
if (avisos.some((a) => a.codigo === "lft-art-715")) {
  // revisar el calendario del tribunal antes de dar el vencimiento
}
```

Si la API manda el código de un aviso, el cliente lo conserva aunque el texto tenga otra redacción. Si no lo manda (una API anterior) o manda uno que esta versión no conoce, el cliente lo saca del texto con su catálogo (`CODIGOS_AVISO` y `codigoAviso` de `mexicoapi`), y un texto que no conoce sale como `otro`. La lista con qué significa cada código está en [la guía de la API](https://github.com/Dagel4k/mexicoapi/blob/main/docs/api/README.md#avisos).

Sin `base`, el cliente usa la API pública, `URL_API` (https://mexicoapi.dagel4k.workers.dev). Una `base` la cambia por otra, como `http://127.0.0.1:8787` (`wrangler dev`) o tu despliegue; con query, fragmento o credenciales (`usuario:clave@`) lanza `TypeError`, y desde 0.2.0 también con `http://`, que solo se acepta para `localhost`, `127.0.0.1` o `[::1]`: para otro host, usa `https://`. Sin red: `crearCliente({ offline: true })` responde todo con los datos del paquete, con las mismas reglas y los mismos errores que la API.

Métodos: `estados`, `estado`, `municipios`, `municipio`, `bancos`, `banco`, `clabe`, `diasHabiles`, `diasInhabiles`, `fixPublicado`, `fixParaOperacion`, `fixUltimo`, `udi`, `uma`, `umaVigente`, `salarioMinimo`, `tarifaIsr`, `status` y `consultar` para cualquier ruta (`api.consultar("/v1/estados/{cve_ent}", { cve_ent: "25" })`). Cada respuesta trae `data` y `meta` como los da la API, más `origen`, `advertencias` y `avisos` (desde 0.2.0).

### Qué responde el paquete y qué la API

Por omisión solo salen a la red los datos que caducan, y solo a la `base` (sin ella, `URL_API`). Los datos estables y los validadores se quedan en tu equipo, y una CLABE solo sale si pides su validación a la API con `{ fuente: "api" }`.

- Datos estables (estados, municipios, bancos) y la validación de la CLABE: salen del paquete por omisión, también cuando el cliente tiene `base`, sin red. Con `{ fuente: "api" }` en la consulta se piden a la API.
- Datos que caducan (FIX, UDIS, días hábiles e inhábiles, UMA, salario mínimo y tarifas de ISR): se piden a la API. Si no responde (red, tiempo agotado, 5xx, 429 o una respuesta que no es de la API), responde el paquete con `origen: "paquete"`, su `meta.as_of` y advertencias: que la API falló y, en las series, que el último dato del paquete tiene más de 7 días (`DIAS_DATOS_RECIENTES`, de `mexicoapi/cliente`). `fixUltimo()` del paquete avisa siempre (desde 0.2.0) que pueden faltar publicaciones recientes (`AVISO_SIN_API`, el mismo aviso del servidor MCP). Un problema de la API (400, 404, 422) no se cambia por el paquete, y lo que el paquete no tiene da `dato-no-disponible`, nunca un valor anterior.
- `{ fuente: "paquete" }` en una consulta, u `offline: true` en el cliente, nunca usan la red. `status()` solo existe en la API: sin red lanza `TypeError`.

Los datos estables del paquete no llevan advertencia de antigüedad: su `as_of` es la fecha del último cambio en la fuente, no de la última revisión, y el paquete no guarda cuándo se construyó. Un catálogo que no cambió en años tiene un `as_of` viejo y está al día. Por eso tampoco avisa `bancos`, aunque es el que más cambia: Banxico actualiza la lista de participantes y la API la revisa cada día, mientras que el paquete trae la de su versión. Si necesitas la lista al día, pide `{ fuente: "api" }`.

### Errores

Cada método lanza `MexicoApiError` si la API (o el paquete, con las mismas reglas) responde con un problema, o si la API no responde y no hay respaldo:

```ts
try {
  await api.banco("999");
} catch (error) {
  if (error instanceof MexicoApiError) {
    error.status; // 404; 0 si la API no respondió
    error.tipo; // "no-encontrado", "dato-no-disponible", "parametro-invalido"...
    error.detail; // el texto de la API
    error.problema; // el problem+json completo
    error.origen; // "api" o "paquete"
    error.url; // la URL consultada, con {clabe} en lugar de una CLABE
  }
}
```

Los tipos de problema están en [docs/api/problemas.md](https://github.com/Dagel4k/mexicoapi/blob/main/docs/api/problemas.md).

### Reintentos y tiempo límite

- `timeoutMs` (10 000 por omisión): tope de cada intento, incluida la lectura del cuerpo. Un intento que agota el tiempo no se repite.
- `reintentos` (2 por omisión, de 0 a 10): ante fallos de red, 5xx y 429, con espera exponencial y algo de azar. Todas las rutas son GET.
- `esperaMaximaMs` (10 000 por omisión; 0 para no esperar nunca): lo más que espera una consulta en total entre reintentos. Nunca reintenta antes de lo que pide un `Retry-After` (lo respeta hasta 60 s). Si esa espera no cabe en lo que queda, no reintenta y responde de inmediato con el error, la caché o el paquete. La API pide 60 s en un 429, así que con los valores por omisión un 429 no se reintenta: una función serverless se cortaría antes.
- `signal`: cancela la consulta, también durante las esperas.

El cliente no sigue redirecciones ni las reintenta (desde 0.2.0): la API no redirige lo que pide el cliente. Lee el cuerpo con un tope de 8 MB (la respuesta más grande, `/v1/municipios`, ronda los 250 KB) y revisa que `data` sea una lista o un objeto según la ruta. Una redirección, o un cuerpo más grande o con otra forma, es una respuesta inesperada (`about:blank`, con el estado HTTP): como con un fallo de la API, las rutas que caducan responden con el paquete y una advertencia.

### Caché

`cache: true` (o `{ ttlMs, maxEntradas }`, 5 minutos y 100 respuestas por omisión) guarda en memoria las respuestas de la API, nunca más de lo que permite su `Cache-Control`, y revalida con `ETag`. También, desde 0.2.0, descuenta de `max-age` la edad con la que llega la respuesta (`Age`), no guarda las respuestas `no-cache` (como las `no-store`) y, si una de ellas llega para algo guardado, deja de usarlo. Si al revalidar la API no responde, usa la respuesta guardada mientras no pase su `stale-if-error` (7 días en la API), con `origen: "api"` y una advertencia con su edad: es más nueva que los datos del paquete.

## Códigos postales (SEPOMEX)

El catálogo de códigos postales es de Correos de México y no se puede redistribuir. Su aviso de uso dice:

> El Catálogo Nacional de Códigos Postales, es elaborado por Correos de México y se proporciona en forma gratuita para uso particular, no estando permitida su comercialización, total o parcial, ni su distribución a terceros bajo ningún concepto.

Por eso este paquete no lo trae ni MéxicoAPI lo publica. `mexicoapi/sepomex` lo descarga en tu equipo del formulario público de Correos de México, como lo haría una persona, lo une con los municipios de INEGI y lo guarda en tu caché local. Antes de pedir nada muestra ese aviso (en stderr, o en la función `aviso`). El uso que hagas de esos datos queda sujeto a los términos de Correos de México.

```ts
import { sepomex } from "mexicoapi/sepomex";

await sepomex.sync(); // descarga y guarda; tarda unos segundos
const cp = await sepomex.cp("80000");
// { cp: "80000", estado: { cve_ent: "25", nombre: "Sinaloa" },
//   municipio: { cvegeo: "25006", nombre: "Culiacán" }, asentamientos: [...] }
await sepomex.colonias("80000");
await sepomex.resumen(); // cuándo se descargó, cuántos códigos, el aviso, dónde quedó
```

`resumen()` trae `advertencias` y, desde 0.2.0, `avisos` con lo que conviene revisar del catálogo: códigos postales con un municipio que no está en INEGI (`municipio-sin-inegi`), que aparecen en más de un municipio (`cp-varios-municipios`) o un aviso de uso distinto del conocido (`aviso-de-uso-sepomex-distinto`).

- Si el sitio bloquea la descarga automática (un 403, un 429 o un CAPTCHA), no se intenta evadir: el error dice cómo bajar el archivo a mano (estado "Todos", formato TXT) y cargarlo con `sepomex.importar("CPdescarga.zip")`, que acepta el ZIP o el TXT.
- La caché queda en `%LOCALAPPDATA%\mexicoapi\sepomex` en Windows y en `$XDG_CACHE_HOME/mexicoapi/sepomex` (o `~/.cache/mexicoapi/sepomex`) en los demás; la opción `dir` la cambia. Si algo falla, la caché anterior queda igual.
- Se guarda en JSON y también en SQLite (`node:sqlite`). Si `node:sqlite` no carga, queda solo en JSON y `resumen().sin_sqlite` dice por qué.
- Memoria: descargar o importar el catálogo completo (unas 160 mil filas) usa unos 340 MB por un momento. La primera consulta lee el JSON (unos 17 MB) y lo deja en la memoria del proceso.
- Los errores son `SepomexError` con `tipo`: `bloqueado`, `sin-respuesta`, `pagina-inesperada`, `archivo-invalido`, `sin-datos`, `cache-invalida`, `ocupado` o `escritura`.

## CLI

```bash
npx mexicoapi clabe 002010077777777771
npx mexicoapi rfc XAXX010101000 --json
npx mexicoapi dias-habiles --autoridad lft --desde 2026-03-16 --dias 5
npx mexicoapi dias-habiles --autoridad sat --tipo-plazo general --desde 2026-07-17 --dias 3
npx mexicoapi dias-habiles --autoridad cnbv --desde 2027-12-28 --dias 5 --permitir-incompleto
npx mexicoapi municipio culiacan
npx mexicoapi municipios 25                 # desde 0.2.0
npx mexicoapi banco 002
npx mexicoapi fix --operacion 2026-10-13    # desde 0.2.0
npx mexicoapi udi 2026-10-01                # desde 0.2.0
npx mexicoapi uma 2026
npx mexicoapi isr mensual 2026
npx mexicoapi sepomex sync
npx mexicoapi sepomex cp 80000
```

```text
$ npx mexicoapi dias-habiles --autoridad sat --tipo-plazo general --desde 2026-07-17 --dias 3
2026-07-17 + 3 días hábiles (sat, general): 2026-08-05
Inhábiles saltados:
  2026-07-20  Primer periodo general de vacaciones de 2026
  ...
Origen: API
```

`fix` (desde 0.2.0) da el FIX que aplica a una operación (`--operacion`), el publicado un día (`--publicado`) o, sin opciones, la publicación más reciente; `udi <fecha>` (desde 0.2.0), la UDI de un día. `dias-habiles`, `fix`, `udi`, `uma`, `salario-minimo` e `isr` consultan primero la API pública (`URL_API`), o la de `--base <url>` o la variable `MEXICOAPI_BASE`, y si no responde usan el paquete y lo dicen en el pie (`Origen: datos del paquete (la API no respondió)`). Con `MEXICOAPI_SIN_RED=1` (o, desde 0.2.0, `true`, `yes`, `si`, `on`, sin distinguir mayúsculas) todo sale del paquete, sin red; `--base` gana a esa variable. Con `0`, `false`, `no`, `off` o vacía se consulta la API, y otro valor es un error de configuración (desde 0.2.0): sale con 2, sin el recordatorio de `--help`, como en el servidor MCP. `estados` (las 32, con su clave) y `municipios <cve_ent>` (todos los de un estado, con el total), los dos desde 0.2.0, `municipio`, `banco` y los validadores salen siempre del paquete, sin red, también con `--base`. `--permitir-incompleto` deja que `dias-habiles` calcule fuera de la cobertura del calendario y lo avise, como `permitir_incompleto=true` en la API. `--json` imprime el resultado completo (los errores, por stderr), `--depurar` muestra el detalle técnico de un error, `-v` la versión y `mexicoapi --help` lista todos los comandos, también `curp`, `nss`, `salario-minimo`, `uma --fecha`, `sepomex importar` y `sepomex resumen`; `mexicoapi <comando> --help` explica cada uno, y desde 0.2.0 un error de uso remite a esa ayuda. Los textos de la API, de los datos y del catálogo de SEPOMEX se imprimen sin caracteres de control. Un error de la API nombra las opciones de la CLI (`--tipo-plazo general`, `--permitir-incompleto`, `--operacion 2026-10-10`) en lugar de sus parámetros (desde 0.2.0); con `--json`, el problema va tal cual.

Códigos de salida:

| Código | Cuándo |
| --- | --- |
| 0 | Todo bien |
| 1 | Dato o resultado inválido (una CLABE con mal dígito, un banco o un año que no existe) o error al ejecutar. En el RFC, un mal dígito verificador solo se avisa y sale con 0 |
| 2 | Uso incorrecto: comando desconocido, falta un argumento u opción (`dias-habiles` sin `--autoridad`, desde 0.2.0; `--autoridad sat` sin `--tipo-plazo`), sobra una (`--tipo-plazo` con `lft`) o uno mal formado (`--dias x`, `sepomex cp 8000`); o un error de configuración, como un `MEXICOAPI_SIN_RED` que no se reconoce o una `--base` o `MEXICOAPI_BASE` que el cliente rechaza, como `http://` a un host que no es local (desde 0.2.0) |

## Otras exportaciones

De `mexicoapi`:

- `digitoControlClabe`, `digitoVerificadorRfc`, `digitoVerificadorCurp` y `digitoVerificadorNss` calculan el dígito verificador a partir de los primeros caracteres (17 en la CLABE y la CURP, 11 o 12 en el RFC, 10 en el NSS). Lanzan `RangeError` si la entrada no tiene la longitud o los caracteres esperados.
- `RFC_GENERICOS` (`XAXX010101000` y `XEXX010101000`), `ENTIDADES_CURP` (la clave de entidad de la CURP y su nombre) y `NOTAS_VALIDACION` (desde 0.2.0: la nota de cada validador; la CLABE tiene una con el catálogo de bancos y otra sin él). `NOTA_VALIDACION`, la nota común de la 0.1.0, sigue exportada pero ningún validador la usa.
- `esFechaIsoValida`: si un texto es una fecha real `AAAA-MM-DD`.
- `CODIGOS_AVISO` y `codigoAviso(texto)` (desde 0.2.0): el catálogo de códigos de los avisos y el código de una advertencia (`otro` si no la conoce). Tipos `Aviso` y `CodigoAviso`.
- `hoyEnMexico(ahora?)` (desde 0.2.0): la fecha de hoy (`AAAA-MM-DD`) en la Ciudad de México, la zona de todas las fechas de MéxicoAPI. `ahora` (un `Date` o milisegundos) fija el reloj, por ejemplo en pruebas.
- `diasDescansoLft(anio)`: los días de descanso obligatorio del artículo 74 de un año, de 2007 a 2100, con su cita. `COBERTURA_LFT` es ese rango y `VIGENCIA_LFT`, la fecha de la última reforma de la LFT que se tomó en cuenta.
- `crearCalendario`: arma un `Calendario` para `sumarDiasHabiles` con tus propios días inhábiles, su cobertura y la fuente de los fines de semana.
- `FUENTE_LFT_74`, `FUENTE_LFT_715` y `FUENTE_CFF_20`: nombre, URL y fragmento citado de esos artículos.

De las entradas de datos: `umas()`, `salariosMinimos()`, `tarifasIsr()` (las listas completas) y `anios` (los años que trae el paquete de cada constante) en `mexicoapi/datos/constantes`; `estados()` en `mexicoapi/datos`; y `meta` (fuente, licencia y `as_of`) en cada una: `mexicoapi/datos`, `mexicoapi/datos/fix`, `mexicoapi/datos/udis`, `mexicoapi/datos/calendarios` y `mexicoapi/datos/constantes`.

## Nombres

- Las funciones y los métodos tipados del cliente, y sus parámetros, van en camelCase: `sumarDiasHabiles`, `tipoPlazo`, `permitirIncompleto`.
- Los datos (`data`, `meta`, los registros de `mexicoapi/datos`), `consultar` y los problemas usan los nombres de la API: `cve_ent`, `nombre_corto`, `tipo_plazo`, `permitir_incompleto`, `inhabiles_saltados`. El servidor MCP (`mexicoapi-mcp`) también.
- La CLI usa los de la API con guiones: `--tipo-plazo`, `--permitir-incompleto`.
- Las reglas y sus textos son los mismos en todas; solo cambia cómo se nombra cada parámetro. `revisarTipoPlazo` da los de la API.
- `diasHabiles` revisa `tipoPlazo` antes de ir a la red o al paquete (desde 0.2.0): con un valor que no es `general` ni `declaraciones_pagos`, con el SAT sin él, o con otra autoridad y con él, lanza `TypeError` con el nombre del método (`Con autoridad=sat falta tipoPlazo: general o declaraciones_pagos.`). La CLI dice `--tipo-plazo`. `consultar` da el `MexicoApiError` de la API, con `tipo_plazo`.

## Privacidad

- Los validadores corren en tu equipo. Un RFC, una CURP o un NSS nunca salen de él. Una CLABE solo sale si pides su validación a la API con `{ fuente: "api" }` (en `clabe()` o en `consultar()`).
- Ni los mensajes de error, ni `url`, ni el problema, ni la cadena de causas traen una CLABE: aparece como `{clabe}`.
- El cliente solo habla con su `base` (sin ella, la API pública, `URL_API`), solo para los datos que caducan o los que pidas con `{ fuente: "api" }`, y no agrega más encabezados que `Accept` e `If-None-Match`. Con `offline: true` no usa la red. `sepomex.sync()` solo habla con el sitio de Correos de México. No hay telemetría.

## Tamaño y compatibilidad

Tamaño con gzip de lo que carga cada entrada (todos sus módulos juntos), en esta versión. El JS se publica sin comentarios; la documentación va en los `.d.ts`.

| Entrada | gzip |
| --- | --- |
| `mexicoapi` | 11.6 KB (una prueba exige 15 KB o menos) |
| `mexicoapi/cliente` | 9.2 KB al importarlo, con el catálogo de problemas, las reglas de la ruta y los códigos de los avisos del núcleo; lo demás del núcleo y cada dataset se cargan solo si responde el paquete |
| `mexicoapi/datos` | 43.7 KB |
| `mexicoapi/datos/fix` | 13.0 KB |
| `mexicoapi/datos/udis` | 18.7 KB |
| `mexicoapi/datos/calendarios` | 15.0 KB |
| `mexicoapi/datos/constantes` | 7.6 KB |

| Entorno | Estado |
| --- | --- |
| Node 22.13 o posterior | Probado en CI con el paquete instalado desde su `.tgz`: Node 22.13.0 (el piso de `engines`) y las líneas 22, 24 y 26 |
| CommonJS (`require`) | Probado en CI: en esas versiones `require()` carga el paquete, que es ESM |
| Cloudflare Workers | Probado en workerd, sin `nodejs_compat` |
| Navegador con bundler | Probado en CI: esbuild empaqueta cada entrada universal con `platform: "browser"` sin módulos de Node; `sideEffects: false` |
| Bun | Probado en CI (Bun 1.4.3) con el paquete instalado desde su `.tgz`: las entradas universales |
| Deno | Probado en CI (Deno 2.9.7) con el paquete instalado desde su `.tgz` en `node_modules` y sin permisos: las entradas universales |
| TypeScript | Tipos incluidos, probados con `moduleResolution` NodeNext y Bundler. Las subrutas (`mexicoapi/datos`, `mexicoapi/cliente`...) piden `node16`, `nodenext` o `bundler`: con `node10` TypeScript no lee `exports` y da TS2307 |

`mexicoapi/sepomex` y la CLI piden Node.

## Licencias

El código es [MIT](https://github.com/Dagel4k/mexicoapi/blob/main/LICENSE). Los datos que trae el paquete no son del proyecto: conservan los términos de la institución que los publica (INEGI, Banxico, DOF, CNBV, SAT, CONASAMI), y cada `meta` dice su fuente y su licencia. El detalle de cada uno está en [DATA_LICENSE.md](https://github.com/Dagel4k/mexicoapi/blob/main/DATA_LICENSE.md). Si publicas estos datos, conserva la cita de la fuente.
