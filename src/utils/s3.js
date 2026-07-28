import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import path from "path";

// S3 Configuration
const s3 = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
    },
});

/**
 * Generate a pre-signed URL for uploading a file to S3 (private access).
 * @param {string} folder - The folder path inside the S3 bucket.
 * @param {string} entityId - The unique identifier for the entity (e.g., user ID, ticket ID).
 * @param {string} originalFileName - The original file name (to preserve extension).
 * @param {string} fileType - The original file Type
 * @returns {Promise<Object>} - Returns `{ uploadUrl, fileKey }`
 */
const generatePresignedUploadUrl = async (folder, entityId, originalFileName,fileType) => {
    const fileExt = path.extname(originalFileName); // Preserve file extension
    const fileKey = `${folder}/${entityId}/${Date.now()}-${uuidv4()}${fileExt}`; // Generate unique filename

    const command = new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: fileKey,
        ContentType:fileType,
        // ACL: "private",
    });

    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 min validity
    return { uploadUrl, fileKey,fileType };
};

/**
 * Generate a pre-signed URL for downloading a private file from S3.
 * (This should only be used by admins)
 * @param {string} fileKey - The key of the file in S3.
 * @returns {Promise<string>} - Pre-signed URL for downloading the file.
 */
const generatePresignedDownloadUrl = async (fileKey) => {
    const command = new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: fileKey,
    });

    return await getSignedUrl(s3, command, { expiresIn: 600 }); // 10 min validity
};


const generateViewUrl = async (fileKey) => {

  const fileName = path.basename(fileKey); // fallback name

  const command = new GetObjectCommand({
    Bucket: process.env.AWS_S3_BUCKET_NAME,
    Key: fileKey,
    ResponseContentDisposition:'inline', // ensures browser opens it
    ResponseContentType: "application/pdf",
  });

  const url = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 min
  return url;
};


export {
    generatePresignedUploadUrl,
    generatePresignedDownloadUrl,
    generateViewUrl
}
