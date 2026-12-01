export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          acao: string
          created_at: string
          detalhes: Json | null
          empresa_id: string | null
          id: string
          ip: string | null
          registro_id: string | null
          tabela_afetada: string | null
          user_id: string | null
        }
        Insert: {
          acao: string
          created_at?: string
          detalhes?: Json | null
          empresa_id?: string | null
          id?: string
          ip?: string | null
          registro_id?: string | null
          tabela_afetada?: string | null
          user_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          detalhes?: Json | null
          empresa_id?: string | null
          id?: string
          ip?: string | null
          registro_id?: string | null
          tabela_afetada?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      cartoes: {
        Row: {
          ativo: boolean
          bandeira: string | null
          created_at: string
          dia_fechamento: number | null
          dia_vencimento: number | null
          empresa_id: string | null
          id: string
          limite: number | null
          nome: string
          ultimos_digitos: string | null
          user_id: string | null
        }
        Insert: {
          ativo?: boolean
          bandeira?: string | null
          created_at?: string
          dia_fechamento?: number | null
          dia_vencimento?: number | null
          empresa_id?: string | null
          id?: string
          limite?: number | null
          nome: string
          ultimos_digitos?: string | null
          user_id?: string | null
        }
        Update: {
          ativo?: boolean
          bandeira?: string | null
          created_at?: string
          dia_fechamento?: number | null
          dia_vencimento?: number | null
          empresa_id?: string | null
          id?: string
          limite?: number | null
          nome?: string
          ultimos_digitos?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cartoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categoria_aprendizado: {
        Row: {
          categoria_id: string
          categoria_nome: string
          created_at: string
          empresa_id: string | null
          frequencia: number
          id: string
          keyword: string
          updated_at: string
        }
        Insert: {
          categoria_id: string
          categoria_nome: string
          created_at?: string
          empresa_id?: string | null
          frequencia?: number
          id?: string
          keyword: string
          updated_at?: string
        }
        Update: {
          categoria_id?: string
          categoria_nome?: string
          created_at?: string
          empresa_id?: string | null
          frequencia?: number
          id?: string
          keyword?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categoria_aprendizado_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categoria_aprendizado_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          ativo: boolean
          created_at: string
          empresa_id: string | null
          icon: string | null
          id: string
          name: string
          type: string
          user_id: string | null
          keywords: string[]
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          empresa_id?: string | null
          icon?: string | null
          id?: string
          name: string
          type: string
          user_id?: string | null
          keywords?: string[]
        }
        Update: {
          ativo?: boolean
          created_at?: string
          empresa_id?: string | null
          icon?: string | null
          id?: string
          name?: string
          type?: string
          user_id?: string | null
          keywords?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "categories_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      centros_custo: {
        Row: {
          ativo: boolean
          created_at: string
          descricao: string | null
          empresa_id: string | null
          id: string
          nome: string
          user_id: string | null
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          empresa_id?: string | null
          id?: string
          nome: string
          user_id?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          empresa_id?: string | null
          id?: string
          nome?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "centros_custo_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          empresa_id: string | null
          id: string
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      diretor_lojas: {
        Row: {
          created_at: string
          diretor_id: string
          empresa_id: string
          id: string
        }
        Insert: {
          created_at?: string
          diretor_id: string
          empresa_id: string
          id?: string
        }
        Update: {
          created_at?: string
          diretor_id?: string
          empresa_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diretor_lojas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          ativo: boolean
          cnpj: string | null
          created_at: string
          documento: string | null
          grupo_id: string | null
          id: string
          nome: string
          tipo_documento: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          cnpj?: string | null
          created_at?: string
          documento?: string | null
          grupo_id?: string | null
          id?: string
          nome: string
          tipo_documento?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cnpj?: string | null
          created_at?: string
          documento?: string | null
          grupo_id?: string | null
          id?: string
          nome?: string
          tipo_documento?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "empresas_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      faturas_pagas: {
        Row: {
          cartao_id: string
          empresa_id: string | null
          id: string
          mes_referencia: string
          pago_em: string
          user_id: string
          valor: number
        }
        Insert: {
          cartao_id: string
          empresa_id?: string | null
          id?: string
          mes_referencia: string
          pago_em?: string
          user_id: string
          valor?: number
        }
        Update: {
          cartao_id?: string
          empresa_id?: string | null
          id?: string
          mes_referencia?: string
          pago_em?: string
          user_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_pagas_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_pagas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      contas_fixas: {
        Row: {
          ativo: boolean
          auto_cartao: boolean
          cartao_id: string | null
          category_id: string | null
          created_at: string
          dia_vencimento: number
          desde: string
          empresa_id: string | null
          id: string
          nome: string
          palavras: string[]
          pular: string[]
          user_id: string | null
          valor_previsto: number
        }
        Insert: {
          ativo?: boolean
          auto_cartao?: boolean
          cartao_id?: string | null
          category_id?: string | null
          created_at?: string
          dia_vencimento: number
          desde?: string
          empresa_id?: string | null
          id?: string
          nome: string
          palavras?: string[]
          pular?: string[]
          user_id?: string | null
          valor_previsto?: number
        }
        Update: {
          ativo?: boolean
          auto_cartao?: boolean
          cartao_id?: string | null
          category_id?: string | null
          created_at?: string
          dia_vencimento?: number
          desde?: string
          empresa_id?: string | null
          id?: string
          nome?: string
          palavras?: string[]
          pular?: string[]
          user_id?: string | null
          valor_previsto?: number
        }
        Relationships: []
      }
      fatura_pagamentos: {
        Row: {
          cartao_id: string
          created_at: string
          empresa_id: string | null
          fatura_ref: string
          id: string
          pago_em: string
          user_id: string | null
          valor: number
        }
        Insert: {
          cartao_id: string
          created_at?: string
          empresa_id?: string | null
          fatura_ref: string
          id?: string
          pago_em?: string
          user_id?: string | null
          valor: number
        }
        Update: {
          cartao_id?: string
          created_at?: string
          empresa_id?: string | null
          fatura_ref?: string
          id?: string
          pago_em?: string
          user_id?: string | null
          valor?: number
        }
        Relationships: []
      }
      orcamentos: {
        Row: {
          category_id: string
          created_at: string
          empresa_id: string | null
          id: string
          user_id: string | null
          valor_limite: number
        }
        Insert: {
          category_id: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          user_id?: string | null
          valor_limite: number
        }
        Update: {
          category_id?: string
          created_at?: string
          empresa_id?: string | null
          id?: string
          user_id?: string | null
          valor_limite?: number
        }
        Relationships: [
          {
            foreignKeyName: "orcamentos_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: true
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orcamentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ativo: boolean
          company_name: string
          created_at: string
          empresa_id: string | null
          grupo_id: string | null
          id: string
          updated_at: string
          user_id: string
          credito_expira_em: string | null
          credito_avisos: Json
        }
        Insert: {
          ativo?: boolean
          company_name?: string
          created_at?: string
          empresa_id?: string | null
          grupo_id?: string | null
          id?: string
          updated_at?: string
          user_id: string
          credito_expira_em?: string | null
          credito_avisos?: Json
        }
        Update: {
          ativo?: boolean
          company_name?: string
          created_at?: string
          empresa_id?: string | null
          grupo_id?: string | null
          id?: string
          updated_at?: string
          user_id?: string
          credito_expira_em?: string | null
          credito_avisos?: Json
        }
        Relationships: [
          {
            foreignKeyName: "profiles_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos"
            referencedColumns: ["id"]
          },
        ]
      }
      termos_aceitos: {
        Row: {
          data_aceite: string
          id: string
          ip: string | null
          user_id: string
          versao_termo: string
          user_agent: string | null
          acesso_pessoal: boolean
        }
        Insert: {
          data_aceite?: string
          id?: string
          ip?: string | null
          user_id: string
          versao_termo?: string
          user_agent?: string | null
          acesso_pessoal?: boolean
        }
        Update: {
          data_aceite?: string
          id?: string
          ip?: string | null
          user_id?: string
          versao_termo?: string
          user_agent?: string | null
          acesso_pessoal?: boolean
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          cartao_id: string | null
          category_id: string | null
          centro_custo_id: string | null
          compra_id: string | null
          created_at: string
          description: string
          empresa_id: string | null
          forma_pagamento: string | null
          id: string
          parcela_atual: number | null
          total_parcelas: number | null
          transaction_date: string
          type: string
          user_id: string | null
          competencia: string | null
          conta_fixa_id: string | null
          ajuste_tipo: string | null
        }
        Insert: {
          amount: number
          cartao_id?: string | null
          category_id?: string | null
          centro_custo_id?: string | null
          compra_id?: string | null
          created_at?: string
          description?: string
          empresa_id?: string | null
          forma_pagamento?: string | null
          id?: string
          parcela_atual?: number | null
          total_parcelas?: number | null
          transaction_date?: string
          type: string
          user_id?: string | null
          competencia?: string | null
          conta_fixa_id?: string | null
          ajuste_tipo?: string | null
        }
        Update: {
          amount?: number
          cartao_id?: string | null
          category_id?: string | null
          centro_custo_id?: string | null
          compra_id?: string | null
          created_at?: string
          description?: string
          empresa_id?: string | null
          forma_pagamento?: string | null
          id?: string
          parcela_atual?: number | null
          total_parcelas?: number | null
          transaction_date?: string
          type?: string
          user_id?: string | null
          competencia?: string | null
          conta_fixa_id?: string | null
          ajuste_tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_cartao_id_fkey"
            columns: ["cartao_id"]
            isOneToOne: false
            referencedRelation: "cartoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_centro_custo_id_fkey"
            columns: ["centro_custo_id"]
            isOneToOne: false
            referencedRelation: "centros_custo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      gerar_contas_fixas: { Args: Record<PropertyKey, never>; Returns: number }
      get_diretor_empresa_ids: { Args: { _user_id: string }; Returns: string[] }
      get_user_empresa_id: { Args: { _user_id: string }; Returns: string }
      get_user_grupo_id: { Args: { _user_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      log_audit: {
        Args: {
          _acao: string
          _detalhes?: Json
          _empresa_id?: string | null
          _registro_id?: string
          _tabela?: string
          _user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user" | "master" | "diretor" | "operador"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "master", "diretor", "operador"],
    },
  },
} as const
