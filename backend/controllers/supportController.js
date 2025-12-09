import nodemailer from "nodemailer";

// Envia un correo de soporte con los datos del formulario
export const sendSupportMessage = async (req, res) => {
  const name = (req.body?.name || "").trim();
  const email = (req.body?.email || "").trim();
  const subject = (req.body?.subject || "").trim();
  const message = (req.body?.message || "").trim();

  if (!name || !email || !subject || !message) {
    return res.status(400).json({ message: "Faltan datos en la consulta de soporte" });
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const to = process.env.SUPPORT_EMAIL_TO || process.env.SMTP_USER;
  const now = new Date().toISOString();

  const mailOptions = {
    from: `"Project G Soporte" <${process.env.SMTP_USER}>`,
    to,
    subject: `[Project G] Nueva consulta de soporte - ${subject}`,
    text: `Nombre: ${name}
Email: ${email}
Fecha: ${now}

Mensaje:
${message}`,
    html: `<p><strong>Nombre:</strong> ${name}</p>
<p><strong>Email:</strong> ${email}</p>
<p><strong>Fecha:</strong> ${now}</p>
<p><strong>Mensaje:</strong></p>
<p>${message.replace(/\n/g, "<br/>")}</p>`,
  };

  try {
    await transporter.sendMail(mailOptions);
    return res.status(200).json({ message: "Tu consulta de soporte ha sido enviada correctamente." });
  } catch (err) {
    console.error("Error enviando correo de soporte", err);
    return res
      .status(500)
      .json({ message: "No se pudo enviar tu consulta de soporte. Inténtalo más tarde." });
  }
};

export default { sendSupportMessage };
