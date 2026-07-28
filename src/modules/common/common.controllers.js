import errorCodes from "#utils/errorCodes.js";
import handleZodErrors from "#utils/errorHandler.js";
import responseHandler from "#utils/responseHandler.js";
import { generatePresignedDownloadUrl, generatePresignedUploadUrl } from "#utils/s3.js";
import successCodes from "#utils/successCodes.js";
import { client } from "#utils/transalator.js";


const generateUploadUrl = async (req, res) => {
    try {
        const { fileName,contentType,folder } = req.body;
        const { id: entityId } = req.user;

        const validFolders = ['user_profile', 'support', 'documents','central','chat', 'restaurant', 'resturant', 'profile', 'driver'];
        if (!validFolders.includes(folder)) {
            return responseHandler.error(res, errorCodes.INVALID_FOLDER_TYPE);
        }

        if (!fileName) {
            return responseHandler.error(res, errorCodes.FILENAME_REQUIRED);
        }

        const { uploadUrl,fileKey,fileType } = await generatePresignedUploadUrl(folder, entityId, fileName,contentType);

        return responseHandler.success(
            res,
            { uploadUrl,fileKey,fileType },
            successCodes.UPLOAD_URL_GENERATED
        );

    } catch (error) {
        console.error("Presigned URL Error:", error);
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
};

const generateDownloadUrl = async (req, res) => {
    try {
        const { fileKey } = req.query;
        const url = await generatePresignedDownloadUrl(fileKey);
    
        return responseHandler.success(res, url , successCodes.DOWNLOAD_URL_GENERATED);
    } catch (error) {
        return responseHandler.error(res, errorCodes.SERVER_ERROR, error);
    }
}

const translateText = async(req,res) => {
    try {
        const { text, target } = req.query;
        console.log(`${process.env.GOOGLE_TRANSLATE_PROJECT_ID}/locations/${process.env.GOOGLE_TRANSLATE_LOCATION}`)
         const request = {
              parent: `${process.env.GOOGLE_TRANSLATE_PROJECT_ID}/locations/${process.env.GOOGLE_TRANSLATE_LOCATION}`,
              contents: [text],
              mimeType: 'text/plain',
              targetLanguageCode: target,
              sourceLanguageCode:'en'
            };
        
            const [response] = await client.translateText(request);
            const translatedText = response.translations[0]?.translatedText || '';
        
            return responseHandler.success(res,{translatedText},successCodes.TRANSLATION_SUCCESS)
    } catch (error) {
        return handleZodErrors(res,error)
    }
}

export default {
    generateUploadUrl,
    generateDownloadUrl,
    translateText
}