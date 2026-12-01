import { useState, useRef, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Volume2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

const Chat = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [empresaId, setEmpresaId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { role, isAdmin, isOperador, loading: roleLoading } = useUserRole();
  const canChat = isAdmin || isOperador; // master, diretor, admin, operador can chat; "user" cannot

  useEffect(() => {
    loadProfileAndMessages();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const loadProfileAndMessages = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    // Get user's empresa_id from profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("empresa_id")
      .eq("user_id", session.user.id)
      .single();

    const empId = profile?.empresa_id || null;
    setEmpresaId(empId);

    // Load messages
    let query = supabase
      .from("chat_messages")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: true });

    if (empId) {
      query = query.eq("empresa_id", empId);
    }

    const { data } = await query;
    if (data) setMessages(data as Message[]);
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    // empresaId can be null for new users without empresa

    const userMessage = input.trim();
    setInput("");
    setIsLoading(true);

    // Save user message WITH empresa_id
    const { data: savedMsg, error: insertError } = await supabase
      .from("chat_messages")
      .insert({ user_id: session.user.id, role: "user", content: userMessage, empresa_id: empresaId })
      .select()
      .single();

    if (insertError) {
      console.error("Chat insert error:", insertError);
      toast({ title: "Erro", description: "Não foi possível enviar a mensagem. Verifique se sua empresa está configurada.", variant: "destructive" });
      setIsLoading(false);
      return;
    }

    if (savedMsg) {
      setMessages(prev => [...prev, savedMsg as Message]);
    }

    // Call AI edge function
    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-financial`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ message: userMessage, empresaId }),
        }
      );

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Erro ao processar mensagem");
      }

      const data = await response.json();

      // Save assistant message WITH empresa_id
      const { data: assistantMsg } = await supabase
        .from("chat_messages")
        .insert({ user_id: session.user.id, role: "assistant", content: data.reply, empresa_id: empresaId })
        .select()
        .single();

      if (assistantMsg) {
        setMessages(prev => [...prev, assistantMsg as Message]);
      }
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const speakMessage = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "pt-BR";
    speechSynthesis.speak(utterance);
  };

  const formatTime = (dateStr: string) => {
    return new Date(dateStr).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 border-b bg-card">
        <h2 className="font-semibold">GESTFIN Chat</h2>
        <p className="text-xs text-muted-foreground">Registre despesas e receitas conversando</p>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
        {messages.length === 0 && (
          <div className="text-center text-muted-foreground py-12 space-y-2">
            <p className="text-lg font-medium">👋 Olá! Sou seu assistente financeiro.</p>
            <p className="text-sm">Experimente digitar algo como:</p>
            <div className="space-y-1 text-sm">
              <p className="italic">"Paguei R$350 de energia elétrica"</p>
              <p className="italic">"Recebi R$5.000 do cliente João"</p>
              <p className="italic">"Mostre o resumo do mês"</p>
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              "flex",
              msg.role === "user" ? "justify-end" : "justify-start"
            )}
          >
            <div
              className={cn(
                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                msg.role === "user"
                  ? "bg-chat-user text-primary-foreground rounded-br-md"
                  : "bg-card border rounded-bl-md"
              )}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>
              <div className={cn(
                "flex items-center gap-2 mt-1",
                msg.role === "user" ? "justify-end" : "justify-between"
              )}>
                <span className={cn(
                  "text-[10px]",
                  msg.role === "user" ? "text-primary-foreground/70" : "text-muted-foreground"
                )}>
                  {formatTime(msg.created_at)}
                </span>
                {msg.role === "assistant" && (
                  <button
                    onClick={() => speakMessage(msg.content)}
                    className="text-muted-foreground hover:text-primary transition-colors"
                  >
                    <Volume2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-card border rounded-2xl rounded-bl-md px-4 py-3">
              <div className="flex gap-1">
                <span className="w-2 h-2 bg-muted-foreground/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-2 h-2 bg-muted-foreground/40 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-2 h-2 bg-muted-foreground/40 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      {canChat ? (
        <form onSubmit={sendMessage} className="p-3 border-t bg-card flex gap-2">
          <Input
            placeholder="Digite uma despesa, receita ou pergunta..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={isLoading}
            className="flex-1"
          />
          <Button type="submit" size="icon" disabled={isLoading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        <div className="p-3 border-t bg-muted/50 flex items-center gap-2 justify-center text-muted-foreground">
          <Lock className="h-4 w-4" />
          <span className="text-sm">Chat bloqueado. Entre em contato com o administrador para liberar o acesso.</span>
        </div>
      )}
    </div>
  );
};

export default Chat;
