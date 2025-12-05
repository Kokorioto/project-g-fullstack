import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loader from "../components/Loader";
import Alert from "../components/Alert";

export default function Register() {
  const navigate = useNavigate();
  const { register, isAuthenticating } = useAuth();

  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // INICIO CAMBIO CONFIRMAR CONTRASENA
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  // FIN CAMBIO CONFIRMAR CONTRASENA
  // INICIO CAMBIO TERMINOS Y CONDICIONES
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  // FIN CAMBIO TERMINOS Y CONDICIONES
  // INICIO CAMBIO MODAL TERMINOS Y CONDICIONES
  const [showTermsModal, setShowTermsModal] = useState(false);
  // FIN CAMBIO MODAL TERMINOS Y CONDICIONES
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
    const strongPwd = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,12}$/;
    if (!strongPwd.test(password)) {
      setError("La contrasena debe tener entre 6 y 12 caracteres, incluir letras, numeros y un simbolo");
      return;
    }
    // FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES
    // INICIO CAMBIO CONFIRMAR CONTRASENA
    if (password !== passwordConfirmation) {
      setError("Las contrasenas no coinciden");
      return;
    }
    // FIN CAMBIO CONFIRMAR CONTRASENA
    // INICIO CAMBIO TERMINOS Y CONDICIONES
    if (!acceptedTerms) {
      setError("Debes aceptar los terminos y condiciones");
      return;
    }
    // FIN CAMBIO TERMINOS Y CONDICIONES

    const result = await register({ nombre, email, password, passwordConfirmation, acceptedTerms });
    if (!result.success) {
      setError(result.message || "No se pudo crear tu cuenta");
      return;
    }
    navigate("/");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-slate-200">
        <h1 className="text-2xl font-bold mb-2 text-center text-slate-800">Crear cuenta</h1>
        <p className="text-center text-sm text-slate-600 mb-4">
          Ya tienes cuenta?
          <button type="button" className="text-blue-600 hover:underline ml-1" onClick={() => navigate("/login")}>Inicia sesion</button>
        </p>
        {error && <Alert type="error" message={error} />}
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="nombre" className="block text-sm font-medium text-slate-700">Nombre</label>
            <input
              id="nombre"
              type="text"
              value={nombre}
              required
              placeholder="Tu nombre"
              onChange={(e) => setNombre(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">Correo Electronico</label>
            <input
              id="email"
              type="email"
              value={email}
              required
              placeholder="usuario@correo.cl"
              onChange={(e) => setEmail(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Ingresa un correo valido</p>
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">Contrasena</label>
            <input
              id="password"
              type="password"
              value={password}
              required
              // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
              minLength={6}
              maxLength={12}
              placeholder="********"
              onChange={(e) => setPassword(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Debe tener entre 6 y 12 caracteres, incluir letras, numeros y un simbolo</p>
            {/* FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES */}
          </div>
          {/* INICIO CAMBIO CONFIRMAR CONTRASENA */}
          <div>
            <label htmlFor="passwordConfirmation" className="block text-sm font-medium text-slate-700">Confirmar contrasena</label>
            <input
              id="passwordConfirmation"
              type="password"
              value={passwordConfirmation}
              required
              // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
              minLength={6}
              maxLength={12}
              placeholder="********"
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Repite la contrasena exactamente igual</p>
          </div>
          {/* FIN CAMBIO CONFIRMAR CONTRASENA */}
          {/* INICIO CAMBIO TERMINOS Y CONDICIONES */}
          <div className="flex items-start gap-2">
            <input
              id="acceptedTerms"
              type="checkbox"
              checked={acceptedTerms}
              required
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <div className="text-sm text-slate-700">
              <label htmlFor="acceptedTerms" className="cursor-pointer">
                He leído y acepto los{" "}
              </label>
              <button
                type="button"
                className="font-medium text-blue-600 hover:underline"
                onClick={() => setShowTermsModal(true)}
              >
                Términos y Condiciones
              </button>
            </div>
          </div>
          {/* FIN CAMBIO TERMINOS Y CONDICIONES */}
          <button
            type="submit"
            disabled={isAuthenticating}
            className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 flex justify-center items-center"
          >
            {isAuthenticating ? <Loader /> : "Crear cuenta"}
          </button>
        </form>
        {/* INICIO CAMBIO MODAL TERMINOS Y CONDICIONES */}
        {showTermsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
            <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-800">Términos y Condiciones de Uso</h2>
                <button
                  type="button"
                  className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
                  onClick={() => setShowTermsModal(false)}
                >
                  ✕
                </button>
              </div>
              <div className="max-h-[70vh] overflow-y-auto px-6 py-4 space-y-4 text-sm leading-relaxed text-slate-700">
                <p>Última actualización: [●]</p>

                <p className="font-semibold">1. Identificación del proveedor y aceptación de los Términos</p>
                <p>
                  1.1. Los presentes Términos y Condiciones de Uso (en adelante, los “Términos” o “TyC”) regulan el acceso y uso de la plataforma web denominada “Project G” (en adelante, la “Plataforma”), dedicada a la intermediación en la compraventa de bienes y servicios digitales entre usuarios.
                </p>
                <p>
                  1.2. La Plataforma es operada por [RAZÓN SOCIAL], RUT [RUT], con domicilio en [CIUDAD, PAÍS] (en adelante, “Project G”, “nosotros” o la “Empresa”).
                </p>
                <p>
                  1.3. Al crear una cuenta, navegar, publicar o concretar transacciones en la Plataforma, tú (“Usuario”) declaras haber leído, comprendido y aceptado íntegramente estos Términos, así como nuestra Política de Privacidad y demás políticas complementarias que se publiquen.
                </p>
                <p>1.4. Si no estás de acuerdo con estos Términos, no debes utilizar la Plataforma.</p>

                <p className="font-semibold">2. Modificación de los Términos</p>
                <p>2.1. Project G podrá modificar estos Términos en cualquier momento. La versión vigente estará siempre disponible en la Plataforma.</p>
                <p>
                  2.2. Cualquier cambio se comunicará mediante aviso en la Plataforma y/o por correo electrónico. El uso continuado de la Plataforma después de dicha comunicación implicará tu aceptación de los nuevos Términos.
                </p>
                <p>2.3. Es tu responsabilidad revisar periódicamente estos Términos para mantenerte informado de posibles actualizaciones.</p>

                <p className="font-semibold">3. Capacidad para contratar</p>
                <p>3.1. Solo pueden registrarse y utilizar la Plataforma personas naturales mayores de 18 años con capacidad legal para contratar, o menores de edad representados por su padre, madre o tutor legal.</p>
                <p>3.2. Al registrarte, declaras bajo tu exclusiva responsabilidad que cumples con este requisito y que utilizas la Plataforma en tu propio nombre o con la debida representación.</p>

                <p className="font-semibold">4. Objeto de la Plataforma y rol de Project G</p>
                <p>
                  4.1. Project G es un intermediario tecnológico que pone a disposición un espacio virtual para que usuarios registrados publiquen, oferten, compren y vendan bienes y servicios digitales (por ejemplo: cuentas de juego, ítems virtuales, códigos, servicios de boosting o ilustraciones digitales).
                </p>
                <p>4.2. Project G no es parte de las transacciones que los usuarios celebren entre sí. Las operaciones se realizan exclusivamente entre comprador y vendedor, quienes asumen la totalidad de los derechos y obligaciones derivados de dichas transacciones.</p>
                <p className="font-semibold">G2G</p>
                <p>4.3. La responsabilidad de Project G se limita a:</p>
                <p>Proveer la infraestructura tecnológica (sitio web y/o aplicación) para que las partes puedan encontrarse.</p>
                <p>Ofrecer, cuando corresponda, un sistema de pago en custodia (escrow) y herramientas de soporte y resolución de disputas.</p>
                <p>Administrar cuentas de usuario, reputación y medidas de seguridad razonables.</p>
                <p>4.4. Project G no garantiza:</p>
                <p>La calidad, legitimidad, seguridad, disponibilidad o adecuación a un propósito específico de los bienes o servicios ofrecidos por los usuarios.</p>
                <p>
                  Que las transacciones realizadas no infrinjan términos de uso de terceros (por ejemplo, reglas de editores de videojuegos). Es responsabilidad exclusiva de cada Usuario revisar y respetar dichos términos.
                </p>

                <p className="font-semibold">5. Registro de cuenta y veracidad de la información</p>
                <p>5.1. Para utilizar funcionalidades principales (comprar, vender, retirar fondos, publicar), debes crear una cuenta, proporcionando datos veraces, completos y actualizados.</p>
                <p>5.2. Te comprometes a:</p>
                <p>No suplantar identidades ni utilizar datos de terceros sin autorización.</p>
                <p>Mantener la confidencialidad de tu contraseña y credenciales.</p>
                <p>Notificar de inmediato a Project G sobre cualquier uso no autorizado de tu cuenta.</p>
                <p>5.3. Eres plenamente responsable de todas las actividades que se realicen desde tu cuenta, incluso si fueron realizadas por terceros a quienes permitiste el acceso.</p>

                <p className="font-semibold">6. Uso permitido de la Plataforma</p>
                <p>
                  6.1. Te obligas a utilizar la Plataforma de forma lícita, respetuosa y conforme a estos Términos, a la normativa chilena vigente, incluida la Ley N.º 19.496 sobre Protección de los Derechos de los Consumidores y demás regulaciones aplicables al comercio electrónico.
                </p>
                <p className="font-semibold">Biblioteca del Congreso de Chile</p>
                <p className="font-semibold">+1</p>
                <p>6.2. De manera enunciativa y no limitativa, queda estrictamente prohibido:</p>
                <p>a) Publicar, ofrecer, comprar o vender bienes o servicios:</p>
                <p>Ilegales o que vulneren derechos de terceros (por ejemplo, software pirateado, claves robadas, productos obtenidos mediante fraude).</p>
                <p>Que infrinjan términos de uso, propiedad intelectual o políticas de juegos, plataformas o servicios de terceros.</p>
                <p>Que impliquen actividades de phishing, estafas, malware o cualquier conducta delictiva.</p>
                <p>b) Utilizar la Plataforma para:</p>
                <p>Enviar spam o mensajes no solicitados.</p>
                <p>Realizar ingeniería inversa, scraping masivo o ataques de seguridad (DDoS, fuerza bruta, etc.).</p>
                <p>Intentar eludir los sistemas de reputación, escrow o resolución de disputas.</p>
                <p>c) Crear múltiples cuentas con fines fraudulentos, de auto-calificación, lavado de reputación o elusión de sanciones.</p>
                <p>6.3. Project G se reserva el derecho de retirar contenidos, cancelar publicaciones y suspender o cerrar cuentas que incumplan estos Términos, sin derecho a indemnización ni reembolso, salvo disposición legal en contrario.</p>

                <p className="font-semibold">7. Publicación de bienes y servicios digitales</p>
                <p>7.1. El Usuario Vendedor declara y garantiza que:</p>
                <p>Es titular legítimo de los bienes digitales ofrecidos o está autorizado para comercializarlos.</p>
                <p>La descripción del producto/servicio es clara, veraz, completa y no induce a error.</p>
                <p>La entrega se realizará en la forma y plazos señalados en la publicación.</p>
                <p>7.2. El vendedor será el único responsable frente al comprador y terceros por:</p>
                <p>Productos defectuosos, no entregados, distintos a lo ofrecido o que dejen de funcionar por causas imputables al vendedor.</p>
                <p>Cualquier infracción a derechos de propiedad intelectual, contractual o de otra naturaleza derivada de sus publicaciones.</p>
                <p className="font-semibold">G2G Support Center</p>
                <p className="font-semibold">+1</p>
                <p>7.3. Project G podrá revisar, moderar, ocultar o eliminar publicaciones que considere inadecuadas, sospechosas o contrarias a estos Términos o a la ley.</p>

                <p className="font-semibold">8. Proceso de compra, pago y sistema de custodia (escrow)</p>
                <p>8.1. Cuando un comprador inicia la compra de un producto o servicio digital, se genera una orden de compra con un número de identificación único y estados asociados (por ejemplo: “Creada”, “Pagada en custodia”, “Entregada”, “Completada”, “En disputa”, “Cancelada”).</p>
                <p>
                  8.2. En las transacciones con medios de pago integrados (por ejemplo, WebPay, PayPal u otros), el monto abonado por el comprador se retendrá en custodia (“escrow”) hasta que:
                </p>
                <p>El vendedor marque la entrega como realizada y</p>
                <p>El comprador la confirme, o venza el plazo definido sin disputa abierta.</p>
                <p>
                  8.3. Si el comprador abre una disputa dentro del plazo establecido, el monto en custodia se mantendrá retenido hasta que Project G emita una resolución interna (reembolso total, parcial o liberación al vendedor), en base a los antecedentes disponibles.
                </p>
                <p>8.4. El comprador declara que entiende y acepta que:</p>
                <p>
                  La Plataforma no controla ni garantiza que los desarrolladores de juegos o plataformas externas no bloqueen cuentas, ítems o claves adquiridas. Cualquier sanción decidida por terceros corre por cuenta y riesgo del comprador.
                </p>
                <p>El sistema de custodia está diseñado para reducir el riesgo, pero no puede eliminarlo completamente.</p>
                <p>8.5. Project G podrá establecer montos mínimos o máximos por transacción, medios de pago disponibles, plazos de confirmación y tiempos para apertura de disputas, los cuales serán informados en la Plataforma.</p>

                <p className="font-semibold">9. Comisiones, cobros y facturación</p>
                <p>9.1. Por cada transacción realizada, Project G podrá cobrar una comisión al vendedor, al comprador o a ambos, según se indique en la Plataforma al momento de la operación.</p>
                <p>9.2. Las comisiones, tarifas y cargos aplicables estarán siempre publicados de forma clara y actualizada. El uso continuado de la Plataforma implica la aceptación de dichas condiciones económicas.</p>
                <p>9.3. El Usuario Vendedor es responsable de emitir los documentos tributarios que correspondan de acuerdo con la legislación chilena (boleta, factura, etc.), según su régimen tributario y calidad de contribuyente.</p>
                <p>
                  9.4. En caso de errores evidentes en el precio producto de fallas técnicas o tipográficas manifiestas, Project G podrá anular o ajustar la transacción conforme a la Ley N.º 19.496 y la doctrina sobre error en el comercio electrónico.
                </p>
                <p className="font-semibold">Alessandri Abogados</p>
                <p className="font-semibold">+1</p>

                <p className="font-semibold">10. Retiros de fondos</p>
                <p>10.1. El saldo a favor de los vendedores quedará registrado en su billetera interna dentro de la Plataforma una vez completadas las transacciones.</p>
                <p>10.2. Para retirar fondos, el vendedor deberá:</p>
                <p>Registrar una cuenta bancaria o medio de pago a su nombre y</p>
                <p>Cumplir con las verificaciones de identidad (KYC) y antecedentes que Project G estime pertinentes.</p>
                <p>10.3. Project G podrá fijar:</p>
                <p>Mínimos de retiro.</p>
                <p>Plazos de procesamiento.</p>
                <p>Comisiones por retiro o costos asociados a plataformas de pago externas.</p>
                <p>10.4. Project G no será responsable por retrasos atribuibles a bancos, pasarelas de pago, días inhábiles u otros terceros.</p>

                <p className="font-semibold">11. Impuestos y obligaciones del Usuario</p>
                <p>
                  11.1. Cada Usuario es totalmente responsable de declarar y pagar los impuestos que correspondan por las operaciones que realice mediante la Plataforma, incluyendo IVA, impuesto a la renta u otros tributos que resulten aplicables.
                </p>
                <p>11.2. Project G no presta servicios de asesoría tributaria ni contable y no asume responsabilidad por el cumplimiento de las obligaciones fiscales de los usuarios.</p>

                <p className="font-semibold">12. Sistema de reputación y resolución de disputas</p>
                <p>12.1. La Plataforma podrá incorporar un sistema de reputación, calificaciones y comentarios asociados a transacciones efectivamente realizadas.</p>
                <p>12.2. Aceptas que:</p>
                <p>Otros usuarios podrán calificar tu desempeño como comprador o vendedor.</p>
                <p>
                  Project G puede utilizar esa información para mostrar tu reputación, aplicar restricciones y/o priorizar o limitar tu participación en ciertas categorías.
                </p>
                <p>
                  12.3. En caso de problemas en una transacción, el comprador podrá abrir una disputa dentro del plazo definido, aportando evidencia (capturas de pantalla, registros de chat, correos, etc.). Project G analizará la información y emitirá una decisión interna, que puede incluir:
                </p>
                <p>Reembolso total o parcial al comprador.</p>
                <p>Liberación total al vendedor.</p>
                <p>Sanciones adicionales (advertencias, bloqueos, suspensión de cuenta).</p>
                <p>
                  12.4. Las resoluciones internas de Project G en materia de disputas se basan en criterios de razonabilidad y en la información disponible, y no sustituyen los derechos que la Ley del Consumidor confiere al Usuario para acudir ante SERNAC o tribunales competentes.
                </p>
                <p className="font-semibold">SERNAC</p>
                <p className="font-semibold">+1</p>

                <p className="font-semibold">13. Propiedad intelectual y contenidos de los usuarios</p>
                <p>
                  13.1. Todo el software, diseño, logos, marcas, código fuente, bases de datos y otros elementos propios de la Plataforma son de propiedad exclusiva de Project G o de sus licenciantes, y se encuentran protegidos por las leyes de propiedad intelectual correspondientes.
                </p>
                <p>
                  13.2. Los contenidos que publiques (descripciones, imágenes, textos, etc.) seguirán siendo de tu propiedad, pero al subirlos otorgas a Project G una licencia gratuita, no exclusiva, mundial y sublicenciable para:
                </p>
                <p>Alojar, reproducir, mostrar y adaptar dichos contenidos en la Plataforma y en materiales promocionales relacionados con el servicio.</p>
                <p>
                  13.3. Declaras que posees los derechos necesarios sobre todo contenido que publiques y que este no infringe derechos de terceros.
                </p>

                <p className="font-semibold">14. Protección de datos personales</p>
                <p>
                  14.1. Project G tratará los datos personales de los usuarios conforme a la Ley N.º 19.628 sobre Protección de la Vida Privada y demás normativa aplicable sobre protección de datos.
                </p>
                <p className="font-semibold">Biblioteca del Congreso de Chile</p>
                <p className="font-semibold">+1</p>
                <p>
                  14.2. La forma, finalidad y condiciones del tratamiento de datos se detallan en la Política de Privacidad de Project G, que forma parte integrante de estos Términos.
                </p>
                <p>
                  14.3. Al utilizar la Plataforma, declaras haber leído y aceptado la Política de Privacidad, y otorgas tu consentimiento informado para el tratamiento de tus datos conforme a lo allí establecido.
                </p>

                <p className="font-semibold">15. Responsabilidad de Project G</p>
                <p>15.1. Project G se compromete a:</p>
                <p>Mantener la Plataforma operativa y razonablemente segura.</p>
                <p>Implementar medidas técnicas y organizativas para proteger los datos y transacciones.</p>
                <p>Atender incidencias y reclamos dentro de plazos razonables.</p>
                <p>15.2. Sin perjuicio de los derechos irrenunciables del consumidor reconocidos por la ley, Project G no será responsable, frente a usuarios o terceros, por:</p>
                <p>a) Daños indirectos, lucro cesante, pérdida de oportunidad o de datos, derivados del uso o imposibilidad de uso de la Plataforma.</p>
                <p>b) Problemas derivados de:</p>
                <p>Errores u omisiones en publicaciones realizadas por los usuarios.</p>
                <p>Incumplimientos contractuales entre comprador y vendedor.</p>
                <p>Sanciones, bloqueos, cierres de cuentas o eliminación de ítems adoptados por empresas de videojuegos u otros terceros.</p>
                <p>c) Fallas, interrupciones o indisponibilidad causadas por:</p>
                <p>Cortes de energía, fallas de proveedores de hosting, ataques informáticos masivos o casos fortuitos y fuerza mayor.</p>
                <p>
                  15.3. En los casos en que Project G pueda ser considerado responsable por daños directos, y siempre que la ley lo permita, la responsabilidad máxima total de Project G frente a un usuario, por cualquier concepto, no excederá el monto efectivamente pagado por dicho usuario a Project G en comisiones durante los últimos 3 meses, contados desde el hecho generador.
                </p>
                <p>
                  15.4. Nada de lo establecido en estos Términos excluye ni limita la responsabilidad de Project G en caso de dolo o culpa grave, ni afecta los derechos irrenunciables que las leyes de protección al consumidor otorguen a los usuarios.
                </p>

                <p className="font-semibold">16. Suspensión y cierre de cuentas</p>
                <p>16.1. Project G podrá, discrecionalmente y sin necesidad de aviso previo, suspender o cerrar tu cuenta cuando:</p>
                <p>Incumplas estos Términos o cualquier otra política de la Plataforma.</p>
                <p>Se detecten actividades sospechosas, fraudulentas o potencialmente ilícitas.</p>
                <p>Se reciba una orden de autoridad competente.</p>
                <p>
                  16.2. En caso de cierre definitivo, Project G procurará, en la medida que la ley lo permita, resolver las transacciones pendientes, pudiendo bloquear preventivamente saldos hasta esclarecer la situación.
                </p>

                <p className="font-semibold">17. Comunicaciones electrónicas</p>
                <p>17.1. Toda comunicación entre Project G y los usuarios se realizará principalmente por medios electrónicos, incluyendo:</p>
                <p>Correos electrónicos a la dirección registrada.</p>
                <p>Notificaciones dentro de la Plataforma.</p>
                <p>17.2. Se considerará que las comunicaciones han sido recibidas y conocidas por el usuario dentro de los 3 días hábiles siguientes a su envío o publicación en la Plataforma.</p>

                <p className="font-semibold">18. Ley aplicable y jurisdicción</p>
                <p>
                  18.1. Estos Términos se rigen por las leyes de la República de Chile, especialmente por la Ley N.º 19.496 sobre Protección de los Derechos de los Consumidores y la normativa sobre comercio electrónico y datos personales.
                </p>
                <p className="font-semibold">SERNAC</p>
                <p className="font-semibold">+1</p>
                <p>
                  18.2. Cualquier controversia que se derive del uso de la Plataforma y que no pueda resolverse de manera amistosa o mediante los canales de soporte de Project G, podrá ser sometida por el usuario a:
                </p>
                <p>El Servicio Nacional del Consumidor (SERNAC) y/o</p>
                <p>Los tribunales ordinarios de justicia con competencia en el domicilio del consumidor, conforme a la Ley N.º 19.496.</p>
                <p className="font-semibold">SERNAC</p>
                <p className="font-semibold">+1</p>

                <p className="font-semibold">19. Aceptación expresa</p>
                <p>
                  19.1. Al hacer clic en el botón “Acepto los Términos y Condiciones”, al registrarte o utilizar la Plataforma de cualquier forma, declaras expresamente que:
                </p>
                <p>a) Has leído íntegramente estos Términos,</p>
                <p>b) Los entiendes y comprendes,</p>
                <p>c) Aceptas quedar legalmente obligado por ellos, y</p>
                <p>d) Cuentas con la capacidad legal suficiente para hacerlo.</p>
                <p>19.2. Si no estás de acuerdo con alguno de estos Términos, no debes utilizar la Plataforma ni crear una cuenta en Project G.</p>
              </div>
              <div className="flex items-center justify-between gap-4 border-t px-6 py-4">
                <Link to="/terminos-y-condiciones" className="text-sm font-medium text-blue-600 hover:underline" onClick={() => setShowTermsModal(false)}>
                  Ver en página completa
                </Link>
                <button
                  type="button"
                  className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900"
                  onClick={() => setShowTermsModal(false)}
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
        {/* FIN CAMBIO MODAL TERMINOS Y CONDICIONES */}
      </div>
    </div>
  );
}
