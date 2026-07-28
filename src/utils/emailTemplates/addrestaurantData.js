export function addrestaurantDetails(data) {
  const title = "Restaurant Details";

  const description = `
<body>
  <table border="0" cellpadding="0" cellspacing="0" width="100%">
    <td bgcolor="#F9FAFC">
      <div align="center" style="padding: 45px 0">
        <table
          border="0"
          cellpadding="0"
          cellspacing="0"
          style="
            font-family: Arial, Helvetica, sans-serif;
            font-size: 16px;
            line-height: 1.5em;
            max-width: 500px;
          "
        >
          <thead>
            <tr>
              <td style="text-align: center">
                <img src="https://droob-taxi-staging.s3.eu-north-1.amazonaws.com/user_profile/88996108520394753/1756989282672-563dc8df-c32a-45b4-a9af-224c15615dda.png"
                     alt="logo" style="margin-bottom: 1rem" />
              </td>
            </tr>
            <tr>
              <td
                style="
                  background-color: #88C664;
                  color: white;
                  padding: 0 20px;
                  border-radius: 15px 15px 0 0;
                "
              >
                <h2 align="center" style="text-align:center;">Your Account Has Been Created</h2>
              </td>
            </tr>
          </thead>
          <tbody
            style="
              background-color: white;
              padding: 40px 20px;
              border-radius: 0 0 15px 15px;
              display: block;
              box-shadow: 0 10px 30px -30px black;
            "
          >
            <tr>
              <td>
                <p align="center" style="margin: 0; color: #475467">
                  Hi <strong>${data.firstName}</strong>,
                </p>
              </td>
            </tr>
            <tr>
              <td>
                <p align="center" style="color: #7A899F; margin: 15px 0; font-size: 14px">
                  Your account has been created by the admin panel. Below are your login credentials:
                </p>
                <div style="text-align: center; margin: 20px 0;">
                  <p><strong>Email:</strong> ${data.email}</p>
                  <p><strong>Password:</strong> ${data.password}</p>
                </div>
                <p align="center" style="color: #7A899F; font-size: 14px">
                  Please login at <a href="${data.loginUrl}" style="color: #88C664; text-decoration: none;">${data.loginUrl}</a>.
                </p>
              </td>
            </tr>
            <tr>
              <td>
                <p align="center" style="color: #7A899F; margin-top: 20px; font-size: 14px">
                  If you did not expect this email, please contact support immediately.
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </td>
  </table>
</body>
`;

  const arabicDescription = `
<body dir="rtl">
  <table border="0" cellpadding="0" cellspacing="0" width="100%">
    <td bgcolor="#F9FAFC">
      <div align="center" style="padding: 45px 0">
        <table
          border="0"
          cellpadding="0"
          cellspacing="0"
          style="
            font-family: Arial, Helvetica, sans-serif;
            font-size: 16px;
            line-height: 1.5em;
            max-width: 500px;
          "
        >
          <thead>
            <tr>
              <td style="text-align: center">
                <img src="https://droob-taxi-staging.s3.eu-north-1.amazonaws.com/user_profile/88996108520394753/1756989282672-563dc8df-c32a-45b4-a9af-224c15615dda.png"
                     alt="الشعار" style="margin-bottom: 1rem" />
              </td>
            </tr>
            <tr>
              <td
                style="
                  background-color: #88C664;
                  color: white;
                  padding: 0 20px;
                  border-radius: 15px 15px 0 0;
                "
              >
                <h2 align="center" style="text-align:center;">تم إنشاء حسابك</h2>
              </td>
            </tr>
          </thead>
          <tbody
            style="
              background-color: white;
              padding: 40px 20px;
              border-radius: 0 0 15px 15px;
              display: block;
              box-shadow: 0 10px 30px -30px black;
            "
          >
            <tr>
              <td>
                <p align="center" style="margin: 0; color: #475467">
                  مرحباً <strong>${data.firstName}</strong>،
                </p>
              </td>
            </tr>
            <tr>
              <td>
                <p align="center" style="color: #7A899F; margin: 15px 0; font-size: 14px">
                  تم إنشاء حسابك بواسطة لوحة الإدارة. فيما يلي بيانات تسجيل الدخول الخاصة بك:
                </p>
                <div style="text-align: center; margin: 20px 0;">
                  <p><strong>البريد الإلكتروني:</strong> ${data.email}</p>
                  <p><strong>كلمة المرور:</strong> ${data.password}</p>
                </div>
                <p align="center" style="color: #7A899F; font-size: 14px">
                  الرجاء تسجيل الدخول على <a href="${data.loginUrl}" style="color: #88C664; text-decoration: none;">${data.loginUrl}</a> وتغيير كلمة المرور الخاصة بك فوراً.
                </p>
              </td>
            </tr>
            <tr>
              <td>
                <p align="center" style="color: #7A899F; margin-top: 20px; font-size: 14px">
                  إذا لم تطلب ذلك، الرجاء التواصل مع الدعم الفني فوراً.
                </p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </td>
  </table>
</body>
`;

  return { title, description, arabicDescription };
}
