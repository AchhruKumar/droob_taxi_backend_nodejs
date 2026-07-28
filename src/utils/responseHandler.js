// const responseHandler = {
    
//     success: (res, data = {}, message, status = 200) => {
//         const userLang = res.locals.lang; // 'en', 'ar', 'sp', etc.
//         console.log('data', data)

//         return res.status(status).json({
//             success: true,
//             statusCode: status,
//             message,
//             data: data || null,
//         });
//     },
//     error: (res, error = {}, message = "", status = 500) => {
//         const userLang = res.locals.lang; // 'en', 'ar', 'sp', etc.

//         let resStatus = error.status || status
//         return res.status(resStatus).json({
//             success: false,
//             statusCode: resStatus,
//             message: message == '' ? error.message : message,
//         });
//     }
// }

// export default responseHandler;

// const responseHandler = {

//   success: (res, dataOrResponseCode = null, maybeResponseCodeOrMessage = null, status = 200) => {
//     const userLang = res.locals.lang || 'en';
//     let data = null;
//     let message = 'Success';

//     // Case 1: Second param is responseCode object
//     if (maybeResponseCodeOrMessage && typeof maybeResponseCodeOrMessage === 'object' && maybeResponseCodeOrMessage.code) {
//       data = dataOrResponseCode || null; // first param is actual data
//       const responseCode = maybeResponseCodeOrMessage;
//       message = typeof responseCode.message === 'object'
//         ? (responseCode.message[userLang] || responseCode.message['en'])
//         : responseCode.message;
//       status = responseCode.status || status;
//     } 
//     // Case 2: Only dataOrResponseCode is passed
//     else if (dataOrResponseCode && typeof dataOrResponseCode === 'object' && dataOrResponseCode.code) {
//       // responseCode object without data
//       const responseCode = dataOrResponseCode;
//       data = null;
//       message = typeof responseCode.message === 'object'
//         ? (responseCode.message[userLang] || responseCode.message['en'])
//         : responseCode.message;
//       status = responseCode.status || status;
//     } 
//     // Case 3: Old style: first param is actual data
//     else {
//       data = dataOrResponseCode;
//       message = maybeResponseCodeOrMessage || 'Success';
//     }

//     return res.status(status).json({
//       success: true,
//       statusCode: status,
//       message,
//       data,
//     });
//   },

//   error: (res, errorOrResponseCode = null, maybeMessage = null, status = 500) => {
//     const userLang = res.locals.lang || 'en';
//     let data = null;
//     let message = 'Error';

//     // Case 1: responseCode object passed
//     if (errorOrResponseCode && typeof errorOrResponseCode === 'object' && errorOrResponseCode.code) {
//       const responseCode = errorOrResponseCode;
//       message = typeof responseCode.message === 'object'
//         ? (responseCode.message[userLang] || responseCode.message['en'])
//         : responseCode.message;
//       status = responseCode.status || status;
//     } 
//     // Case 2: custom message passed
//     else if (maybeMessage) {
//       message = maybeMessage;
//       data = errorOrResponseCode;
//     } 
//     // Case 3: old style error object/string
//     else if (errorOrResponseCode) {
//       message = typeof errorOrResponseCode === 'string'
//         ? errorOrResponseCode
//         : (errorOrResponseCode.message || 'Error');
//       data = typeof errorOrResponseCode === 'object' ? errorOrResponseCode : null;
//     }

//     return res.status(status).json({
//       success: false,
//       statusCode: status,
//       message,
//       data,
//     });
//   }
// };

// export default responseHandler;



// const responseHandler = {

//   success: (res, dataOrResponseCode = null, maybeResponseCodeOrMessage = null, status = 200) => {
//     const userLang = res.locals.lang || 'en'; // default to English
//     let data = null;
//     let message = 'Success';

//     console.log('userLang : ',userLang)

//     // Case 1: Second param is responseCode object
//     if (maybeResponseCodeOrMessage && typeof maybeResponseCodeOrMessage === 'object' && maybeResponseCodeOrMessage.code) {
//       data = dataOrResponseCode || null; // first param is actual data
//       const responseCode = maybeResponseCodeOrMessage;

//       if (typeof responseCode === 'object') {
//         message = responseCode.message[userLang] || responseCode.message['en'];
//       } 
//       else {
//         message = responseCode.message;
//       }

//       status = responseCode.status || status;
//     } 
//     // Case 2: Only dataOrResponseCode is passed
//     else if (dataOrResponseCode && typeof dataOrResponseCode === 'object' && dataOrResponseCode.code) {
//       const responseCode = dataOrResponseCode;
//       data = null;

//       if (typeof responseCode === 'object') {
//         message = responseCode.message[userLang] || responseCode.message['en'];
//       } else {
//         message = responseCode.message;
//       }

//       status = responseCode.status || status;
//     } 
//     // Case 3: Old style: first param is actual data
//     else {
//       data = dataOrResponseCode;
//       message = maybeResponseCodeOrMessage || 'Success';
//     }

//     return res.status(status).json({
//       success: true,
//       statusCode: status,
//       message,  // now a string, not object
//       data,
//     });
//   },

//   error: (res, errorOrResponseCode = null, maybeMessage = null, status = 500) => {
//     const userLang = res.locals.lang || 'en';
//     let data = null;
//     let message = 'Error';

//         console.log('userLang : ',userLang)

//     if (errorOrResponseCode && typeof errorOrResponseCode === 'object' && errorOrResponseCode.code) {
//       const responseCode = errorOrResponseCode;

//       if (typeof responseCode === 'object') {
//         message = responseCode.message[userLang] || responseCode.message['en'];
//       } else {
//         message = responseCode.message;
//       }

//       status = responseCode.status || status;
//     } else if (maybeMessage) {
//       message = maybeMessage;
//       data = errorOrResponseCode;
//     } else if (errorOrResponseCode) {
//       message = typeof errorOrResponseCode === 'string'
//         ? errorOrResponseCode
//         : (errorOrResponseCode.message || 'Error');
//       data = typeof errorOrResponseCode === 'object' ? errorOrResponseCode : null;
//     }

//     return res.status(status).json({
//       success: false,
//       statusCode: status,
//       message, // always string
//       data,
//     });
//   }
// };

const responseHandler = {
  success: (res, data = null, responseCode = null) => {
    if (res.headersSent) return;

    const userLang = res.locals.lang || 'en';

    let message = 'Success';
    let status = 200;

    // If a responseCode object is passed
    if (responseCode && responseCode.code) {
      message = responseCode.message[userLang] || responseCode.message['en'];
      status = responseCode.status || 200;
    }

    return res.status(status).json({
      success: true,
      statusCode: status,
      message,
      data,
    });
  },

  error: (res, responseCode = null, error = null,isCustomMessage=false,customMessage='Error') => {
    if (res.headersSent) return;

    const userLang = res.locals.lang || 'en';

    let message = 'Error';
    let status = 500;
    let data = null;

    // If a responseCode object is passed
    if (responseCode && responseCode.code) {
      message = responseCode.message[userLang] || responseCode.message['en'];
      status = responseCode.status || 500;
    }
    else if (typeof responseCode === 'string') {
      message = responseCode;
    }
    else if (responseCode && responseCode.message) {
      message = responseCode.message;
      data = responseCode;
    }

    if(isCustomMessage){
      message = customMessage;
    }

    console.log('isCustomMessage : ',isCustomMessage)
    console.log('customMessage : ',customMessage)
    console.log('message : ',message)


    return res.status(status).json({
      success: false,
      statusCode: status,
      message,
      data,
    });
  }
};


export default responseHandler;

