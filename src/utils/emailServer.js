import nodemailer from "nodemailer";

const emailTransporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587, // Use 465 for SSL
    secure: false, // Set to true if using port 465
    auth: {
        user: 'droobtaxi@gmail.com',
        pass: 'sezsphpkgmeuyyos',
    },
});

const sendEmail = async ({ to, subject, text, html = "" }) => {
    try {
        const mailOptions = {
            from: 'droobtaxi@gmail.com',
            to,
            subject,
            text,
            html, // <-- Add this
        };

        await emailTransporter.sendMail(mailOptions);

        console.log(`✅ Email sent to: ${to}`);
        return true;
    } catch (error) {
        console.error(`❌ Error sending email to ${to}:`, error);
        return false;
    }
};

export {
    sendEmail
}