import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { sendChatMessage } from "../services/chatService";

import "./ChatWidget.css";

const MAX_INPUT_LENGTH = 500;
const MAX_HISTORY_SENT = 12;

const GREETING = {
    role: "assistant",
    local: true, // shown on screen, never sent to the server
    content:
        "Hi, I'm the MediConnect Health Assistant. Tell me what you're " +
        "experiencing and I can share general information and point you " +
        "to the right type of doctor. I can't diagnose, and in an " +
        "emergency please call 112."
};


function ChatWidget() {

    const [open, setOpen] = useState(false);
    const [messages, setMessages] = useState([GREETING]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const bottomRef = useRef(null);


    // Keep the latest message in view
    useEffect(() => {
        if (open && bottomRef.current) {
            bottomRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, loading, open]);


    const handleSend = async (event) => {

        event.preventDefault();

        const text = input.trim();

        if (!text || loading) {
            return;
        }

        const userMessage = { role: "user", content: text };
        const updated = [...messages, userMessage];

        setMessages(updated);
        setInput("");
        setError("");
        setLoading(true);

        try {
            // Only real conversation turns go to the server
            const history = updated
                .filter((message) => !message.local)
                .slice(-MAX_HISTORY_SENT)
                .map(({ role, content }) => ({ role, content }));

            // The conversation must start with a user message
            while (history.length > 0 && history[0].role !== "user") {
                history.shift();
            }

            const data = await sendChatMessage(history);

            setMessages((current) => [
                ...current,
                {
                    role: "assistant",
                    content: data.reply,
                    urgency: data.urgency,
                    department: data.suggested_department
                }
            ]);

        } catch (err) {
            setError(err.message);

        } finally {
            setLoading(false);
        }
    };


    const handleReset = () => {
        setMessages([GREETING]);
        setError("");
        setInput("");
    };


    if (!open) {
        return (
            <button
                type="button"
                className="cw-launcher"
                onClick={() => setOpen(true)}
                aria-label="Open health assistant"
            >
                💬 Health assistant
            </button>
        );
    }


    return (
        <section className="cw-panel" aria-label="Health assistant chat">

            <header className="cw-header">
                <div>
                    <strong>Health Assistant</strong>
                    <span>General information only</span>
                </div>

                <div className="cw-header-actions">
                    <button
                        type="button"
                        onClick={handleReset}
                        title="Start a new chat"
                    >
                        New chat
                    </button>

                    <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Close chat"
                    >
                        ×
                    </button>
                </div>
            </header>


            <div className="cw-messages">

                {messages.map((message, index) => (
                    <div
                        key={index}
                        className={`cw-row cw-row-${message.role}`}
                    >

                        <div
                            className={
                                `cw-bubble cw-bubble-${message.role}` +
                                (message.urgency === "emergency"
                                    ? " cw-bubble-emergency"
                                    : "")
                            }
                        >
                            {message.content}
                        </div>

                        {/* Emergency actions */}
                        {message.urgency === "emergency" && (
                            <div className="cw-actions">
                                <a className="cw-btn cw-btn-danger" href="tel:112">
                                    Call 112
                                </a>
                                <a className="cw-btn cw-btn-danger" href="tel:108">
                                    Call 108 (ambulance)
                                </a>
                                <Link
                                    className="cw-btn cw-btn-outline"
                                    to="/emergency"
                                    onClick={() => setOpen(false)}
                                >
                                    Emergency page
                                </Link>
                            </div>
                        )}

                        {/* Suggested department */}
                        {message.department && message.urgency !== "emergency" && (
                            <div className="cw-actions">
                                <Link
                                    className="cw-btn cw-btn-primary"
                                    to={`/hospitals?q=${encodeURIComponent(message.department)}`}
                                    onClick={() => setOpen(false)}
                                >
                                    Find {message.department} hospitals
                                </Link>
                            </div>
                        )}

                        {message.urgency === "urgent" && (
                            <p className="cw-note">
                                This sounds like something to get checked soon.
                            </p>
                        )}

                    </div>
                ))}

                {loading && (
                    <div className="cw-row cw-row-assistant">
                        <div className="cw-bubble cw-bubble-assistant cw-typing">
                            Thinking...
                        </div>
                    </div>
                )}

                {error && <p className="cw-error">{error}</p>}

                <div ref={bottomRef} />

            </div>


            <form className="cw-form" onSubmit={handleSend}>

                <input
                    type="text"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    maxLength={MAX_INPUT_LENGTH}
                    placeholder="Describe your symptoms or question..."
                    aria-label="Your message"
                    disabled={loading}
                />

                <button type="submit" disabled={loading || !input.trim()}>
                    Send
                </button>

            </form>

            <p className="cw-disclaimer">
                Not medical advice. In an emergency call 112.
            </p>

        </section>
    );
}

export default ChatWidget;
