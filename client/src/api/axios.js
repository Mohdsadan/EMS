import axios from 'axios'

const api = axios.create({
    baseURL: (import.meta.env.VITE_BASE_URL || "http://localhost:4000") + "/api"
})

// Attach Auth token to all network request
api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    console.log("Token from localStorage:", token);

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    console.log("Headers:", config.headers);

    return config;
});

export default api;