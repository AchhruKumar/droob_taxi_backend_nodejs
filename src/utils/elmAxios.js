import axios from "axios";

// 1. Clean any trailing whitespace, quotes, or accidental semicolons
const cleanBaseUrl = process.env.ELM_BASE_URL
  ? process.env.ELM_BASE_URL.replace(/['";\s]/g, "").replace(/\/$/, "")
  : "";

// ◄ Updated Log: Prints the sanitized string being sent to Axios
console.log("🚀 Sanitized Elm Target Base URL:", cleanBaseUrl);

const elmAxios = axios.create({
  baseURL: cleanBaseUrl, 
  timeout: 15000,
  headers: { 
    'Content-Type': 'application/json',
    'app-id': process.env.ELM_APP_ID?.replace(/['";\s]/g, ""),
    'app-key': process.env.ELM_APP_KEY?.replace(/['";\s]/g, "")
  }
});

export default elmAxios;