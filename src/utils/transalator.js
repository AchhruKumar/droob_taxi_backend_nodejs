import path from 'path';
import { TranslationServiceClient } from '@google-cloud/translate';



// Initialize Google Cloud Translation client
const client = new TranslationServiceClient({
  keyFilename: path.join(process.cwd(), 'src/keys/google-credentials.json'), // Use current working directory
});

const translate = async() => {
  try {
     const request = {
      parent: `${process.env.GOOGLE_TRANSLATE_PROJECT_ID}/locations/${process.env.GOOGLE_TRANSLATE_LOCATION}`,
      contents: [text],
      mimeType: 'text/plain',
      targetLanguageCode: target,
    };

    const [response] = await client.translateText(request);
    const translatedText = response.translations[0]?.translatedText || '';

    return translatedText

  } catch (error) {
    throw error
  }
}

export {
  translate,
  client
}