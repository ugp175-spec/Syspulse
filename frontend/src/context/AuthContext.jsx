
import { useState } from "react";
import AuthContext from "./auth-context";
import api from "../services/api";

export function AuthProvider({ children }) {

    // Read the saved token when React initializes
    const [token, setToken] = useState(
        () => localStorage.getItem("syspulse_token")
    );

    // Save token after successful authentication
    const saveToken = (newToken) => {
        localStorage.setItem("syspulse_token", newToken);
        setToken(newToken);
    };

    // Login user
    const login = async (email, password) => {
        const response = await api.post("/auth/login", {
            email,
            password
        });

        const data = response.data;

        const newToken =
            data.token ||
            data.data?.token ||
            data.accessToken;

        if (!newToken) {
            throw new Error("Login response did not contain a token.");
        }

        saveToken(newToken);

        return data;
    };

    // Register user
    const register = async (name, email, password) => {
        const response = await api.post("/auth/register", {
            name,
            email,
            password
        });

        const data = response.data;

        const newToken =
            data.token ||
            data.data?.token ||
            data.accessToken;

        if (!newToken) {
            throw new Error(
                "Registration response did not contain a token."
            );
        }

        saveToken(newToken);

        return data;
    };

    // Logout user
    const logout = () => {
        localStorage.removeItem("syspulse_token");
        setToken(null);
    };

    const value = {
        token,
        isAuthenticated: Boolean(token),
        loading: false,
        login,
        register,
        logout
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}
