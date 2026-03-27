"use client"

import { cn } from "@/lib/utils"
import { Mic, MicOff, Settings, Bot, User } from "lucide-react"
import { useState, useEffect, useRef } from "react"

interface Message {
    id: string
    role: "user" | "assistant"
    content: string
    timestamp: Date
}

interface LiquidGlassVoiceAssistantProps {
    className?: string
}

type VoiceState = "idle" | "listening" | "processing" | "speaking"

export function LiquidGlassVoiceAssistant({ className }: LiquidGlassVoiceAssistantProps) {
    const [voiceState, setVoiceState] = useState<VoiceState>("idle")
    const [transcript, setTranscript] = useState("")
    const [volume, setVolume] = useState(0)
    const [messages, setMessages] = useState<Message[]>([
        {
            id: "1",
            role: "assistant",
            content: "Hello! I'm your AI assistant. Say 'Hey AI' or tap the microphone to start speaking.",
            timestamp: new Date()
        }
    ])
    const messagesEndRef = useRef<HTMLDivElement>(null)

    // Simulate audio level visualization
    useEffect(() => {
        if (voiceState === "listening" || voiceState === "speaking") {
            const interval = setInterval(() => {
                setVolume(Math.random() * 100)
            }, 100)
            return () => clearInterval(interval)
        }
        setVolume(0)
    }, [voiceState])

    // Auto-scroll to bottom of messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [messages])

    const toggleVoice = () => {
        if (voiceState === "idle") {
            setVoiceState("listening")
            // Simulate listening
            setTimeout(() => {
                const userMessage: Message = {
                    id: Date.now().toString(),
                    role: "user",
                    content: "Hello, how can you help me?",
                    timestamp: new Date()
                }
                setMessages(prev => [...prev, userMessage])
                setVoiceState("processing")

                // Simulate processing
                setTimeout(() => {
                    const assistantMessage: Message = {
                        id: (Date.now() + 1).toString(),
                        role: "assistant",
                        content: "I can help you with a variety of tasks including answering questions, providing information, and having conversations. What would you like to know?",
                        timestamp: new Date()
                    }
                    setMessages(prev => [...prev, assistantMessage])
                    setVoiceState("speaking")

                    // Simulate speaking complete
                    setTimeout(() => {
                        setVoiceState("idle")
                    }, 2000)
                }, 1500)
            }, 2000)
        } else {
            setVoiceState("idle")
            setTranscript("")
        }
    }

    const waveformBars = [4, 6, 3, 8, 2, 5, 7, 4, 6, 3, 8, 2, 5, 7]

    return (
        <div
            className={cn(
                // Base glass container
                "w-full rounded-2xl border border-[var(--glass-border)]",
                "bg-[var(--glass-bg)] backdrop-blur-xl backdrop-saturate-150",
                // Complex shadow system for depth
                "shadow-[var(--glass-shadow),var(--glass-shadow-inset)]",
                // Top highlight gradient
                "before:pointer-events-none before:absolute before:inset-0 before:rounded-2xl",
                "before:bg-[var(--glass-highlight)]",
                // Subtle edge glow
                "after:pointer-events-none after:absolute after:inset-0 after:rounded-2xl",
                "after:bg-[var(--glass-edge-glow)]",
                "overflow-hidden",
                className
            )}
        >
            <div className="relative z-10 flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-[var(--glass-border-subtle)]">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                            <Bot className="h-4 w-4 text-primary-foreground" />
                        </div>
                        <div>
                            <span className="text-sm font-medium">AI Voice Assistant</span>
                            <div className="flex items-center gap-1.5">
                                <div className={cn(
                                    "h-1.5 w-1.5 rounded-full",
                                    voiceState === "listening" || voiceState === "speaking"
                                        ? "animate-pulse bg-green-400"
                                        : "bg-muted-foreground/50"
                                )} />
                                <span className="text-xs opacity-70">
                                    {voiceState === "idle" && "Ready"}
                                    {voiceState === "listening" && "Listening..."}
                                    {voiceState === "processing" && "Processing..."}
                                    {voiceState === "speaking" && "Speaking"}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        aria-label="Assistant settings"
                        className="p-2 rounded-lg hover:bg-[var(--glass-bg-hover)] transition-colors"
                    >
                        <Settings className="h-4 w-4 text-muted-foreground" />
                    </button>
                </div>

                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.map((message) => (
                        <div
                            key={message.id}
                            className={cn(
                                "flex gap-3",
                                message.role === "user" ? "flex-row-reverse" : "flex-row"
                            )}
                        >
                            {/* Avatar */}
                            <div className={cn(
                                "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
                                message.role === "user"
                                    ? "bg-muted"
                                    : "bg-primary"
                            )}>
                                {message.role === "user" ? (
                                    <User className="h-4 w-4 text-foreground" />
                                ) : (
                                    <Bot className="h-4 w-4 text-primary-foreground" />
                                )}
                            </div>

                            {/* Message Bubble */}
                            <div className={cn(
                                "max-w-[80%] rounded-2xl p-3",
                                message.role === "user"
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-[var(--glass-bg-hover)] border border-[var(--glass-border-subtle)]"
                            )}>
                                <p className="text-sm">{message.content}</p>
                                <span className={cn(
                                    "text-xs opacity-60",
                                    message.role === "user" ? "text-primary-foreground" : "text-muted-foreground"
                                )}>
                                    {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>

                {/* Audio Waveform Visualization */}
                {(voiceState === "listening" || voiceState === "speaking") && (
                    <div className="px-4 py-2 border-t border-[var(--glass-border-subtle)]">
                        <div className="flex items-center justify-center gap-1 h-8 mb-2">
                            {waveformBars.map((baseHeight, index) => (
                                <div
                                    key={index}
                                    className={cn(
                                        "w-1 rounded-full animate-pulse bg-primary"
                                    )}
                                    style={{
                                        height: `${Math.max(4, baseHeight * 4 * (volume / 100))}px`,
                                        animationDelay: `${index * 50}ms`,
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {/* Microphone Button */}
                <div className="p-4 border-t border-[var(--glass-border-subtle)]">
                    <div className="flex justify-center">
                        <button
                            aria-label={voiceState === "idle" ? "Activate voice assistant" : "Deactivate voice assistant"}
                            onClick={toggleVoice}
                            className={cn(
                                "group inline-flex h-20 w-20 items-center justify-center rounded-full",
                                "border border-[var(--glass-border-subtle)] bg-[var(--glass-bg)] backdrop-blur-sm",
                                "shadow-[var(--glass-shadow-subtle)]",
                                "transition-all duration-300",
                                voiceState === "listening"
                                    ? "bg-destructive/20 border-destructive animate-pulse"
                                    : voiceState === "processing" || voiceState === "speaking"
                                        ? "bg-primary/20 border-primary"
                                        : "hover:bg-[var(--glass-bg-hover)] hover:scale-105",
                                "active:scale-95"
                            )}
                        >
                            {voiceState === "idle" ? (
                                <Mic className="h-10 w-10 text-foreground transition-transform duration-200 group-hover:scale-110" />
                            ) : voiceState === "listening" ? (
                                <MicOff className="h-10 w-10 text-destructive animate-pulse" />
                            ) : (
                                <Mic className="h-10 w-10 text-primary animate-pulse" />
                            )}
                        </button>
                    </div>
                    <p className="text-center text-sm text-muted-foreground mt-3">
                        {voiceState === "idle" && "Tap to start speaking"}
                        {voiceState === "listening" && "Listening..."}
                        {voiceState === "processing" && "Processing your request..."}
                        {voiceState === "speaking" && "Speaking..."}
                    </p>
                </div>
            </div>
        </div>
    )
}