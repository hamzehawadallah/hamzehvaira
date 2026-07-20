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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_participants: {
        Row: {
          activity_id: string
          created_at: string
          email: string
          id: string
          invite_token: string
          invited_at: string
          last_emailed_at: string | null
          name: string | null
          source: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          email: string
          id?: string
          invite_token?: string
          invited_at?: string
          last_emailed_at?: string | null
          name?: string | null
          source?: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          email?: string
          id?: string
          invite_token?: string
          invited_at?: string
          last_emailed_at?: string | null
          name?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_participants_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "assessment_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_prompts: {
        Row: {
          key: string
          template: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          key: string
          template: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          key?: string
          template?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          enabled: boolean
          id: number
          model: string
          provider: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          enabled?: boolean
          id?: number
          model?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          enabled?: boolean
          id?: number
          model?: string
          provider?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      assessment_activities: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          organization_id: string | null
          public_link_enabled: boolean
          public_token: string
          status: string
          updated_at: string
          version_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          organization_id?: string | null
          public_link_enabled?: boolean
          public_token?: string
          status?: string
          updated_at?: string
          version_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          organization_id?: string | null
          public_link_enabled?: boolean
          public_token?: string
          status?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_activities_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_activities_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_attempts: {
        Row: {
          activity_id: string | null
          ai_exposure: string | null
          completed_at: string | null
          context_answers: Json
          fn_area: string | null
          id: string
          matrix_cell: string | null
          maturity_level: number | null
          narrative: Json | null
          organization_id: string | null
          report_token: string | null
          respondent_email: string | null
          respondent_name: string | null
          role_tier: string | null
          scores: Json | null
          sector: string | null
          started_at: string
          status: Database["public"]["Enums"]["attempt_status"]
          updated_at: string
          user_id: string | null
          version_id: string
        }
        Insert: {
          activity_id?: string | null
          ai_exposure?: string | null
          completed_at?: string | null
          context_answers?: Json
          fn_area?: string | null
          id?: string
          matrix_cell?: string | null
          maturity_level?: number | null
          narrative?: Json | null
          organization_id?: string | null
          report_token?: string | null
          respondent_email?: string | null
          respondent_name?: string | null
          role_tier?: string | null
          scores?: Json | null
          sector?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["attempt_status"]
          updated_at?: string
          user_id?: string | null
          version_id: string
        }
        Update: {
          activity_id?: string | null
          ai_exposure?: string | null
          completed_at?: string | null
          context_answers?: Json
          fn_area?: string | null
          id?: string
          matrix_cell?: string | null
          maturity_level?: number | null
          narrative?: Json | null
          organization_id?: string | null
          report_token?: string | null
          respondent_email?: string | null
          respondent_name?: string | null
          role_tier?: string | null
          scores?: Json | null
          sector?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["attempt_status"]
          updated_at?: string
          user_id?: string | null
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_attempts_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "assessment_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_attempts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_attempts_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      assessment_versions: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          title: string
          version: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          title: string
          version: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          title?: string
          version?: string
        }
        Relationships: []
      }
      attempt_answers: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          option_id: string
          question_id: string
          score: number | null
          updated_at: string
        }
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          option_id: string
          question_id: string
          score?: number | null
          updated_at?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          option_id?: string
          question_id?: string
          score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attempt_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_answers_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "question_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempt_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      benchmarks: {
        Row: {
          axes: Json | null
          axes_key: string
          behavioural_readiness: number | null
          created_at: string
          creative_readiness: number | null
          digital_readiness: number | null
          edited_at: string | null
          edited_by: string | null
          fn_area: string | null
          functional_readiness: number | null
          generated_at: string | null
          id: string
          rationale: Json | null
          role_tier: string | null
          sector: string | null
          source: string
          updated_at: string
          version_id: string
        }
        Insert: {
          axes?: Json | null
          axes_key: string
          behavioural_readiness?: number | null
          created_at?: string
          creative_readiness?: number | null
          digital_readiness?: number | null
          edited_at?: string | null
          edited_by?: string | null
          fn_area?: string | null
          functional_readiness?: number | null
          generated_at?: string | null
          id?: string
          rationale?: Json | null
          role_tier?: string | null
          sector?: string | null
          source?: string
          updated_at?: string
          version_id: string
        }
        Update: {
          axes?: Json | null
          axes_key?: string
          behavioural_readiness?: number | null
          created_at?: string
          creative_readiness?: number | null
          digital_readiness?: number | null
          edited_at?: string | null
          edited_by?: string | null
          fn_area?: string | null
          functional_readiness?: number | null
          generated_at?: string | null
          id?: string
          rationale?: Json | null
          role_tier?: string | null
          sector?: string | null
          source?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: []
      }
      dimension_intros: {
        Row: {
          body: string | null
          created_at: string
          dimension: string
          enabled: boolean
          eyebrow: string | null
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          dimension: string
          enabled?: boolean
          eyebrow?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dimension?: string
          enabled?: boolean
          eyebrow?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_settings: {
        Row: {
          client_id: string | null
          enabled: boolean
          from_address: string | null
          from_name: string | null
          id: number
          provider: string
          tenant_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          client_id?: string | null
          enabled?: boolean
          from_address?: string | null
          from_name?: string | null
          id?: number
          provider?: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          client_id?: string | null
          enabled?: boolean
          from_address?: string | null
          from_name?: string | null
          id?: number
          provider?: string
          tenant_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          body_html: string
          body_text: string | null
          description: string | null
          enabled: boolean
          key: string
          name: string
          subject: string
          updated_at: string
          updated_by: string | null
          variables: string[]
        }
        Insert: {
          body_html: string
          body_text?: string | null
          description?: string | null
          enabled?: boolean
          key: string
          name: string
          subject: string
          updated_at?: string
          updated_by?: string | null
          variables?: string[]
        }
        Update: {
          body_html?: string
          body_text?: string | null
          description?: string | null
          enabled?: boolean
          key?: string
          name?: string
          subject?: string
          updated_at?: string
          updated_by?: string | null
          variables?: string[]
        }
        Relationships: []
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          attempt_id: string | null
          created_at: string
          email: string
          id: string
          invited_by: string | null
          organization_id: string
          role: string
          status: string
          token: string
        }
        Insert: {
          accepted_at?: string | null
          attempt_id?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role?: string
          status?: string
          token?: string
        }
        Update: {
          accepted_at?: string | null
          attempt_id?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: string
          status?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          narrative: Json | null
          sector: string | null
          slug: string
          updated_at: string
          version_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          narrative?: Json | null
          sector?: string | null
          slug: string
          updated_at?: string
          version_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          narrative?: Json | null
          sector?: string | null
          slug?: string
          updated_at?: string
          version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "organizations_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      preamble_options: {
        Row: {
          created_at: string
          id: string
          key: string
          label: string
          position: number
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          label: string
          position?: number
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          label?: string
          position?: number
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "preamble_options_key_fkey"
            columns: ["key"]
            isOneToOne: false
            referencedRelation: "preamble_questions"
            referencedColumns: ["key"]
          },
        ]
      }
      preamble_questions: {
        Row: {
          created_at: string
          helper_text: string | null
          is_benchmark_axis: boolean
          key: string
          position: number
          prompt: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          helper_text?: string | null
          is_benchmark_axis?: boolean
          key: string
          position?: number
          prompt: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          helper_text?: string | null
          is_benchmark_axis?: boolean
          key?: string
          position?: number
          prompt?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      question_options: {
        Row: {
          body: string
          created_at: string
          id: string
          label: string
          position: number
          preamble_value: string | null
          question_id: string
          score: number | null
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          label: string
          position: number
          preamble_value?: string | null
          question_id: string
          score?: number | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          label?: string
          position?: number
          preamble_value?: string | null
          question_id?: string
          score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          created_at: string
          dimension: Database["public"]["Enums"]["dimension"] | null
          helper_text: string | null
          id: string
          position: number
          preamble_key: string | null
          prompt: string
          tag: Database["public"]["Enums"]["question_tag"]
          version_id: string
        }
        Insert: {
          created_at?: string
          dimension?: Database["public"]["Enums"]["dimension"] | null
          helper_text?: string | null
          id?: string
          position: number
          preamble_key?: string | null
          prompt: string
          tag: Database["public"]["Enums"]["question_tag"]
          version_id: string
        }
        Update: {
          created_at?: string
          dimension?: Database["public"]["Enums"]["dimension"] | null
          helper_text?: string | null
          id?: string
          position?: number
          preamble_key?: string | null
          prompt?: string
          tag?: Database["public"]["Enums"]["question_tag"]
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "assessment_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      report_facts: {
        Row: {
          body: string
          created_at: string
          duration_seconds: number
          id: string
          is_active: boolean
          position: number
          reference: string | null
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          duration_seconds?: number
          id?: string
          is_active?: boolean
          position?: number
          reference?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          duration_seconds?: number
          id?: string
          is_active?: boolean
          position?: number
          reference?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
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
          role: Database["public"]["Enums"]["app_role"]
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
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_admin: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_org_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "super_admin" | "client_admin" | "respondent"
      attempt_status: "in_progress" | "completed"
      dimension: "digital" | "behavioural" | "functional" | "creative"
      question_tag: "readiness" | "willingness" | "preamble"
      role_tier:
        | "individual_contributor"
        | "team_lead"
        | "manager"
        | "senior_leader"
        | "executive"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["super_admin", "client_admin", "respondent"],
      attempt_status: ["in_progress", "completed"],
      dimension: ["digital", "behavioural", "functional", "creative"],
      question_tag: ["readiness", "willingness", "preamble"],
      role_tier: [
        "individual_contributor",
        "team_lead",
        "manager",
        "senior_leader",
        "executive",
      ],
    },
  },
} as const
