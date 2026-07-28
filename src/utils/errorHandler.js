import responseHandler from "./responseHandler.js";
import errorCodes from "./errorCodes.js";
import z from "zod"

// const handleZodErrors = (res, error) => {
//     console.log('handleZodErrors', error);

//     if (error instanceof z.ZodError) {
//         return responseHandler.error(res, {
//             code: "VALIDATION_ERROR",
//             message: error.errors.map(err => err.message).join(", "),
//             status: 400
//         });
//     }

//     if (error.code === "P2002") { // Unique constraint violation
//         const model = error.meta?.modelName || ""; // Extract model name
//         const field = error.meta?.target?.join(", ") || "field"; // Extract field(s)

//         return responseHandler.error(res, {
//             code: `${model.toUpperCase()}_${field.toUpperCase()}_ALREADY_EXISTS`,
//             message: `${model} with the same ${field} already exists.`,
//             status: 400
//         });
//     }

//     if (error.code === "P2025") {
//         return responseHandler.error(res, errorCodes.PERMISSION_NOT_ASSIGNED);
//     }

//     return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
// };

// const handleZodErrors = (res, error) => {
//     console.log('handleZodErrors', error);

//     if (error instanceof z.ZodError) {
//         return responseHandler.error(res, {
//             code: "VALIDATION_ERROR",
//             message: error.errors.map(err => err.message).join(", "),
//             status: 400
//         });
//     }

//     if (error.code === "P2002") {
//         const model = error.meta?.modelName || "";
//         const field = error.meta?.target?.join(", ") || "field";
//         return responseHandler.error(res, {
//             code: `${model.toUpperCase()}_${field.toUpperCase()}_ALREADY_EXISTS`,
//             message: `${model} with the same ${field} already exists.`,
//             status: 400
//         });
//     }

//     if (error.code === "P2025") {
//         const model = error.meta?.modelName || "Record";
//         const cause = error.meta?.cause || "Record not found.";
//         return responseHandler.error(res, {
//             code: `${model.toUpperCase()}_NOT_FOUND`,
//             message: `${cause}`,
//             status: 404
//         });
//     }

//     return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
// };


const handleZodErrors = (res, error) => {
    console.log("handleZodErrors", error);

    if (error instanceof z.ZodError) {
        return responseHandler.error(res, {
            code: "VALIDATION_ERROR",
            message: error.errors.map(err => err.message).join(", "),
            status: 400
        });
    }

    if (error.code === "P2002") {
        const model = error.meta?.modelName || "";
        const field = error.meta?.target?.join(", ") || "field";
        return responseHandler.error(res, {
            code: `${model.toUpperCase()}_${field.toUpperCase()}_ALREADY_EXISTS`,
            message: `${model} with the same ${field} already exists.`,
            status: 400
        });
    }

    if (error.code === "P2025") {
        const model = error.meta?.modelName || "Record";
        const cause = error.meta?.cause || "Record not found.";
        return responseHandler.error(res, {
            code: `${model.toUpperCase()}_NOT_FOUND`,
            message: `${cause}`,
            status: 404
        });
    }

    return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
};


export default handleZodErrors