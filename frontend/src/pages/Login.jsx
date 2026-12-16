
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../context/useAuth";
import "./Login.css";

function Login() {
    const navigate = useNavigate();
    const { login } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async (event) => {
        event.preventDefault();

        setError("");
        setLoading(true);

        try {
            await login(email, password);

            navigate("/dashboard", { replace: true });

        } catch (err) {
            console.error("Login error:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Unable to login. Please try again."
            );

        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page">
            <div className="login-container">

                <div className="login-brand">
                    <div className="brand-icon">S</div>
                    <h1>SysPulse</h1>
                </div>

                <div className="login-heading">
                    <p className="welcome-text">WELCOME BACK</p>

                    <h2>Sign in to SysPulse</h2>

                    <p>
                        Monitor your systems. Understand your infrastructure.
                    </p>
                </div>

                <form onSubmit={handleLogin}>

                    <div className="form-group">
                        <label htmlFor="email">
                            Email address
                        </label>

                        <input
                            id="email"
                            type="email"
                            placeholder="you@example.com"
                            value={email}
                            onChange={(event) =>
                                setEmail(event.target.value)
                            }
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">
                            Password
                        </label>

                        <input
                            id="password"
                            type="password"
                            placeholder="Enter your password"
                            value={password}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                            required
                        />
                    </div>

                    {error && (
                        <div className="message error-message">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="login-button"
                        disabled={loading}
                    >
                        {loading ? "Signing in..." : "Sign in"}
                    </button>

                </form>

                <div className="register-link">
                    <p>
                        Don't have an account?{" "}
                        <Link to="/register">
                            Create account
                        </Link>
                    </p>
                </div>

                <div className="login-footer">
                    <p>
                        Secure access to your system monitoring platform.
                    </p>

                    <span>SYSPULSE © 2026</span>
                </div>

            </div>
        </div>
    );
}

export default Login;
