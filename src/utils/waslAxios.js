// utils/waslAxios.js
import axios from "axios";

const waslAxios = axios.create({
  baseURL: process.env.WASL_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    "client-id": process.env.WASL_CLIENT_ID,
    "app-id": process.env.WASL_APP_ID,
    "app-key": process.env.WASL_APP_KEY,
  },
});

export default waslAxios;
