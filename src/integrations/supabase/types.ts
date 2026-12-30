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
      admin_seed: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      app_alerts: {
        Row: {
          automation_id: string | null
          body: string | null
          created_at: string
          id: string
          job_id: string | null
          kind: string | null
          pushed_at: string | null
          read_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          automation_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          kind?: string | null
          pushed_at?: string | null
          read_at?: string | null
          title: string
        }
        Update: {
          automation_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          job_id?: string | null
          kind?: string | null
          pushed_at?: string | null
          read_at?: string | null
          title?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      automation_runs: {
        Row: {
          automation_id: string | null
          automation_name: string | null
          created_at: string
          detail: string | null
          id: string
          job_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          automation_id?: string | null
          automation_name?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          job_id?: string | null
          status?: string
        }
        Update: {
          automation_id?: string | null
          automation_name?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          job_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          actions: NonNullable<Json>
          conditions: NonNullable<Json>
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          last_run_at: string | null
          name: string
          trigger: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          conditions?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name: string
          trigger?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          actions?: NonNullable<Json>
          conditions?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name?: string
          trigger?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      billing_documents: {
        Row: {
          amount_paid: number
          approval_mode: string | null
          approved_at: string | null
          approved_by: string | null
          client_address: string | null
          client_email: string | null
          client_id: string | null
          client_name: string | null
          client_phone: string | null
          converted_from: string | null
          converted_to: string | null
          created_at: string
          created_by: string | null
          deposit_enabled: boolean
          deposit_paid: boolean
          deposit_paid_at: string | null
          deposit_payment_method: string | null
          deposit_type: string
          deposit_value: number
          discount_total: number
          discounts: NonNullable<Json>
          doc_number: string
          due_date: string | null
          id: string
          issue_date: string | null
          job_id: string | null
          kind: string
          notes: string | null
          paid: boolean
          payment_method: string | null
          photos: NonNullable<Json>
          sender_address: string | null
          sender_email: string | null
          sender_name: string | null
          sender_phone: string | null
          sender_profile_id: string | null
          sender_website: string | null
          share_expires_at: string | null
          share_token: string | null
          signature_data_url: string | null
          signed_at: string | null
          signed_ip: string | null
          signed_user_agent: string | null
          signer_name: string | null
          status: string
          subtotal: number
          tax_rate: number
          tax_total: number
          terms: string | null
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          approval_mode?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_address?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name?: string | null
          client_phone?: string | null
          converted_from?: string | null
          converted_to?: string | null
          created_at?: string
          created_by?: string | null
          deposit_enabled?: boolean
          deposit_paid?: boolean
          deposit_paid_at?: string | null
          deposit_payment_method?: string | null
          deposit_type?: string
          deposit_value?: number
          discount_total?: number
          discounts?: NonNullable<Json>
          doc_number: string
          due_date?: string | null
          id?: string
          issue_date?: string | null
          job_id?: string | null
          kind: string
          notes?: string | null
          paid?: boolean
          payment_method?: string | null
          photos?: NonNullable<Json>
          sender_address?: string | null
          sender_email?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sender_profile_id?: string | null
          sender_website?: string | null
          share_expires_at?: string | null
          share_token?: string | null
          signature_data_url?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signer_name?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          tax_total?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          approval_mode?: string | null
          approved_at?: string | null
          approved_by?: string | null
          client_address?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name?: string | null
          client_phone?: string | null
          converted_from?: string | null
          converted_to?: string | null
          created_at?: string
          created_by?: string | null
          deposit_enabled?: boolean
          deposit_paid?: boolean
          deposit_paid_at?: string | null
          deposit_payment_method?: string | null
          deposit_type?: string
          deposit_value?: number
          discount_total?: number
          discounts?: NonNullable<Json>
          doc_number?: string
          due_date?: string | null
          id?: string
          issue_date?: string | null
          job_id?: string | null
          kind?: string
          notes?: string | null
          paid?: boolean
          payment_method?: string | null
          photos?: NonNullable<Json>
          sender_address?: string | null
          sender_email?: string | null
          sender_name?: string | null
          sender_phone?: string | null
          sender_profile_id?: string | null
          sender_website?: string | null
          share_expires_at?: string | null
          share_token?: string | null
          signature_data_url?: string | null
          signed_at?: string | null
          signed_ip?: string | null
          signed_user_agent?: string | null
          signer_name?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          tax_total?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_documents_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "billing_documents_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "sender_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_items: {
        Row: {
          created_at: string
          description: string
          discount_type: string
          discount_value: number
          document_id: string
          id: string
          item_name: string | null
          photo_path: string | null
          qty: number
          sort_order: number
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          discount_type?: string
          discount_value?: number
          document_id: string
          id?: string
          item_name?: string | null
          photo_path?: string | null
          qty?: number
          sort_order?: number
          unit_price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          discount_type?: string
          discount_value?: number
          document_id?: string
          id?: string
          item_name?: string | null
          photo_path?: string | null
          qty?: number
          sort_order?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "billing_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_emails: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          address: string | null
          company_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          company_name: string
          company_type: string[] | null
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          percentage: number | null
          updated_at: string
          w9_path: string | null
        }
        ComputedFields: never
        Insert: {
          company_name: string
          company_type?: string[] | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          percentage?: number | null
          updated_at?: string
          w9_path?: string | null
        }
        Update: {
          company_name?: string
          company_type?: string[] | null
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          percentage?: number | null
          updated_at?: string
          w9_path?: string | null
        }
        Relationships: []
      }
      custom_roles: {
        Row: {
          created_at: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          name: string
        }
        Update: {
          created_at?: string
          name?: string
        }
        Relationships: []
      }
      dispatch_messages: {
        Row: {
          body: string
          channel: string
          contact_name: string | null
          contact_type: string
          created_at: string
          created_by: string | null
          direction: string
          error: string | null
          id: string
          job_id: string | null
          phone: string
          status: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel?: string
          contact_name?: string | null
          contact_type?: string
          created_at?: string
          created_by?: string | null
          direction?: string
          error?: string | null
          id?: string
          job_id?: string | null
          phone: string
          status?: string
        }
        Update: {
          body?: string
          channel?: string
          contact_name?: string | null
          contact_type?: string
          created_at?: string
          created_by?: string | null
          direction?: string
          error?: string | null
          id?: string
          job_id?: string | null
          phone?: string
          status?: string
        }
        Relationships: []
      }
      door_centers: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          phone: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_purpose_examples: {
        Row: {
          ai_suggestion: string
          created_at: string
          doc_id: string | null
          final_purpose: string
          id: string
          items_summary: string
        }
        ComputedFields: never
        Insert: {
          ai_suggestion?: string
          created_at?: string
          doc_id?: string | null
          final_purpose: string
          id?: string
          items_summary?: string
        }
        Update: {
          ai_suggestion?: string
          created_at?: string
          doc_id?: string | null
          final_purpose?: string
          id?: string
          items_summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_purpose_examples_doc_id_fkey"
            columns: ["doc_id"]
            isOneToOne: false
            referencedRelation: "billing_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      expense_accounts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          number: string | null
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name: string
          notes?: string | null
          number?: string | null
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          number?: string | null
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_accounts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_attachments: {
        Row: {
          created_at: string
          expense_id: string
          file_mime: string | null
          file_path: string
          id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expense_id: string
          file_mime?: string | null
          file_path: string
          id?: string
          position?: number
        }
        Update: {
          created_at?: string
          expense_id?: string
          file_mime?: string | null
          file_path?: string
          id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "expense_attachments_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_line_items: {
        Row: {
          description: string | null
          expense_id: string
          id: string
          line_total: number | null
          position: number
          product_id: string | null
          product_number: string | null
          quantity: number | null
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          expense_id: string
          id?: string
          line_total?: number | null
          position?: number
          product_id?: string | null
          product_number?: string | null
          quantity?: number | null
          unit_price?: number | null
        }
        Update: {
          description?: string | null
          expense_id?: string
          id?: string
          line_total?: number | null
          position?: number
          product_id?: string | null
          product_number?: string | null
          quantity?: number | null
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_line_items_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          account_id: string | null
          ai_raw: Json | null
          category_id: string | null
          created_at: string
          created_by: string | null
          currency: string | null
          customer_po: string | null
          id: string
          invoice_date: string | null
          invoice_number: string | null
          job_id: string | null
          notes: string | null
          source: string | null
          source_message_id: string | null
          status: Database["public"]["Enums"]["expense_status"]
          subject: string | null
          subtotal: number | null
          tax_amount: number | null
          tax_rate: number | null
          total: number | null
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          ai_raw?: Json | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_po?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string | null
          job_id?: string | null
          notes?: string | null
          source?: string | null
          source_message_id?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          subject?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total?: number | null
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          account_id?: string | null
          ai_raw?: Json | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          customer_po?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string | null
          job_id?: string | null
          notes?: string | null
          source?: string | null
          source_message_id?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          subject?: string | null
          subtotal?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total?: number | null
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      home_views: {
        Row: {
          assigned_roles: string[]
          assigned_user_ids: string[]
          config: NonNullable<Json>
          created_at: string
          id: string
          is_default: boolean
          is_shared: boolean
          name: string
          source_view_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_roles?: string[]
          assigned_user_ids?: string[]
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_default?: boolean
          is_shared?: boolean
          name: string
          source_view_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          assigned_roles?: string[]
          assigned_user_ids?: string[]
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_default?: boolean
          is_shared?: boolean
          name?: string
          source_view_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_views_source_view_id_fkey"
            columns: ["source_view_id"]
            isOneToOne: false
            referencedRelation: "home_views"
            referencedColumns: ["id"]
          },
        ]
      }
      install_colors: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      install_groups: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      install_models: {
        Row: {
          colors: string[]
          created_at: string
          group_id: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          colors?: string[]
          created_at?: string
          group_id: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          colors?: string[]
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "install_models_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "install_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      install_sizes: {
        Row: {
          created_at: string
          height: string
          id: string
          label: string | null
          sort_order: number
          updated_at: string
          width: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height: string
          id?: string
          label?: string | null
          sort_order?: number
          updated_at?: string
          width: string
        }
        Update: {
          created_at?: string
          height?: string
          id?: string
          label?: string | null
          sort_order?: number
          updated_at?: string
          width?: string
        }
        Relationships: []
      }
      install_sub_items: {
        Row: {
          created_at: string
          group_id: string
          id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "install_sub_items_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "install_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      installers: {
        Row: {
          created_at: string
          email: string | null
          id: string
          install_types: string[]
          name: string
          phone_number: string | null
          updated_at: string
          w9_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          install_types?: string[]
          name: string
          phone_number?: string | null
          updated_at?: string
          w9_path?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          install_types?: string[]
          name?: string
          phone_number?: string | null
          updated_at?: string
          w9_path?: string | null
        }
        Relationships: []
      }
      invoice_payments: {
        Row: {
          amount: number
          check_no: string | null
          collected_by_name: string | null
          created_at: string
          created_by: string | null
          document_id: string
          id: string
          method: string | null
          note: string | null
          paid_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          check_no?: string | null
          collected_by_name?: string | null
          created_at?: string
          created_by?: string | null
          document_id: string
          id?: string
          method?: string | null
          note?: string | null
          paid_at?: string
        }
        Update: {
          amount?: number
          check_no?: string | null
          collected_by_name?: string | null
          created_at?: string
          created_by?: string | null
          document_id?: string
          id?: string
          method?: string | null
          note?: string | null
          paid_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payments_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "billing_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      job_installations: {
        Row: {
          color: string | null
          created_at: string
          group_id: string | null
          group_name: string | null
          id: string
          job_id: string
          model_id: string | null
          model_name: string | null
          notes: string | null
          parts_po: string | null
          size_id: string | null
          size_label: string | null
          sort_order: number
          sub_items: NonNullable<Json>
          system_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          job_id: string
          model_id?: string | null
          model_name?: string | null
          notes?: string | null
          parts_po?: string | null
          size_id?: string | null
          size_label?: string | null
          sort_order?: number
          sub_items?: NonNullable<Json>
          system_type?: string | null
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          job_id?: string
          model_id?: string | null
          model_name?: string | null
          notes?: string | null
          parts_po?: string | null
          size_id?: string | null
          size_label?: string | null
          sort_order?: number
          sub_items?: NonNullable<Json>
          system_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_installations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "install_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_installations_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "install_models"
            referencedColumns: ["id"]
          },
        ]
      }
      job_types: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          address: string | null
          cc_fee: number | null
          check_no: string | null
          client_id: string | null
          co_parts: number | null
          comp_type: string | null
          company: string | null
          company_1: string | null
          company_id: string | null
          completed_at_date: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          deposit_amount: number | null
          deposit_check_no: string | null
          deposit_date: string | null
          deposit_payment_method: string | null
          deposit_received: boolean
          extra_fields: NonNullable<Json>
          id: string
          installer_id: string | null
          installer_name: string | null
          job_date: string | null
          job_time: string | null
          job_time_end: string | null
          job_type: string | null
          manual_percentage: number | null
          maps: string | null
          marketer_collected: boolean
          marketer_fixed_amount: number
          marketer_pay_mode: string
          notes: string | null
          notified_at: string | null
          notified_lead_minutes: number[]
          notify_channels: string[]
          notify_enabled: boolean
          notify_lead_minutes: number
          notify_lead_minutes_list: number[]
          office_fixed_amount: number
          office_parts: number | null
          office_pay_mode: string
          paid: boolean | null
          parts: number | null
          payment: string | null
          phone_no: string | null
          pickup_door_center_id: string | null
          po_number: string | null
          price: number | null
          scheduled_completion_date: string | null
          status: string | null
          tech_fixed_amount: number
          tech_name: string | null
          tech_pay_mode: string
          tip: number | null
          total_marketer: number | null
          total_office: number | null
          total_tech: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          cc_fee?: number | null
          check_no?: string | null
          client_id?: string | null
          co_parts?: number | null
          comp_type?: string | null
          company?: string | null
          company_1?: string | null
          company_id?: string | null
          completed_at_date?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          deposit_amount?: number | null
          deposit_check_no?: string | null
          deposit_date?: string | null
          deposit_payment_method?: string | null
          deposit_received?: boolean
          extra_fields?: NonNullable<Json>
          id?: string
          installer_id?: string | null
          installer_name?: string | null
          job_date?: string | null
          job_time?: string | null
          job_time_end?: string | null
          job_type?: string | null
          manual_percentage?: number | null
          maps?: string | null
          marketer_collected?: boolean
          marketer_fixed_amount?: number
          marketer_pay_mode?: string
          notes?: string | null
          notified_at?: string | null
          notified_lead_minutes?: number[]
          notify_channels?: string[]
          notify_enabled?: boolean
          notify_lead_minutes?: number
          notify_lead_minutes_list?: number[]
          office_fixed_amount?: number
          office_parts?: number | null
          office_pay_mode?: string
          paid?: boolean | null
          parts?: number | null
          payment?: string | null
          phone_no?: string | null
          pickup_door_center_id?: string | null
          po_number?: string | null
          price?: number | null
          scheduled_completion_date?: string | null
          status?: string | null
          tech_fixed_amount?: number
          tech_name?: string | null
          tech_pay_mode?: string
          tip?: number | null
          total_marketer?: number | null
          total_office?: number | null
          total_tech?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          cc_fee?: number | null
          check_no?: string | null
          client_id?: string | null
          co_parts?: number | null
          comp_type?: string | null
          company?: string | null
          company_1?: string | null
          company_id?: string | null
          completed_at_date?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          deposit_amount?: number | null
          deposit_check_no?: string | null
          deposit_date?: string | null
          deposit_payment_method?: string | null
          deposit_received?: boolean
          extra_fields?: NonNullable<Json>
          id?: string
          installer_id?: string | null
          installer_name?: string | null
          job_date?: string | null
          job_time?: string | null
          job_time_end?: string | null
          job_type?: string | null
          manual_percentage?: number | null
          maps?: string | null
          marketer_collected?: boolean
          marketer_fixed_amount?: number
          marketer_pay_mode?: string
          notes?: string | null
          notified_at?: string | null
          notified_lead_minutes?: number[]
          notify_channels?: string[]
          notify_enabled?: boolean
          notify_lead_minutes?: number
          notify_lead_minutes_list?: number[]
          office_fixed_amount?: number
          office_parts?: number | null
          office_pay_mode?: string
          paid?: boolean | null
          parts?: number | null
          payment?: string | null
          phone_no?: string | null
          pickup_door_center_id?: string | null
          po_number?: string | null
          price?: number | null
          scheduled_completion_date?: string | null
          status?: string | null
          tech_fixed_amount?: number
          tech_name?: string | null
          tech_pay_mode?: string
          tip?: number | null
          total_marketer?: number | null
          total_office?: number | null
          total_tech?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_installer_id_fkey"
            columns: ["installer_id"]
            isOneToOne: false
            referencedRelation: "installers"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          email: string
          failed: number
          locked_until: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email: string
          failed?: number
          locked_until?: string | null
          updated_at?: string
        }
        Update: {
          email?: string
          failed?: number
          locked_until?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      marketer_types: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      message_send_log: {
        Row: {
          body_rendered: string
          channel: string
          error: string | null
          id: string
          job_id: string | null
          recipient_name: string | null
          recipient_phone: string | null
          recipient_type: string | null
          sent_at: string
          sent_by: string | null
          status: string
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          body_rendered: string
          channel: string
          error?: string | null
          id?: string
          job_id?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          recipient_type?: string | null
          sent_at?: string
          sent_by?: string | null
          status?: string
          template_id?: string | null
        }
        Update: {
          body_rendered?: string
          channel?: string
          error?: string | null
          id?: string
          job_id?: string | null
          recipient_name?: string | null
          recipient_phone?: string | null
          recipient_type?: string | null
          sent_at?: string
          sent_by?: string | null
          status?: string
          template_id?: string | null
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          body: string
          channel_default: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          recipient_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel_default?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          recipient_type: string
          updated_at?: string
        }
        Update: {
          body?: string
          channel_default?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          recipient_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      messaging_settings: {
        Row: {
          account_name: string | null
          account_sid: string
          auth_token: string
          from_number: string | null
          id: string
          phone_number_sid: string | null
          provider: string
          updated_at: string
          updated_by: string | null
          webhook_set: boolean
          whatsapp_enabled: boolean
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_sid: string
          auth_token: string
          from_number?: string | null
          id?: string
          phone_number_sid?: string | null
          provider?: string
          updated_at?: string
          updated_by?: string | null
          webhook_set?: boolean
          whatsapp_enabled?: boolean
          whatsapp_number?: string | null
        }
        Update: {
          account_name?: string | null
          account_sid?: string
          auth_token?: string
          from_number?: string | null
          id?: string
          phone_number_sid?: string | null
          provider?: string
          updated_at?: string
          updated_by?: string | null
          webhook_set?: boolean
          whatsapp_enabled?: boolean
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      mfa_email_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          session_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          session_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          session_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mfa_sessions: {
        Row: {
          created_at: string
          method: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          method: string
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          method?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      mfa_settings: {
        Row: {
          method: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          method?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          method?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mfa_skips: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mfa_trusted_devices: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          token_hash: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          token_hash: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          token_hash?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          channel: string
          error: string | null
          id: string
          job_id: string
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          error?: string | null
          id?: string
          job_id: string
          sent_at?: string
          status: string
        }
        Update: {
          channel?: string
          error?: string | null
          id?: string
          job_id?: string
          sent_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_charges: {
        Row: {
          amount: number
          charge_date: string | null
          created_at: string
          description: string | null
          id: string
          marketer: string
          paid: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          charge_date?: string | null
          created_at?: string
          description?: string | null
          id?: string
          marketer: string
          paid?: boolean
          updated_at?: string
        }
        Update: {
          amount?: number
          charge_date?: string | null
          created_at?: string
          description?: string | null
          id?: string
          marketer?: string
          paid?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      pending_invites: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          role: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role: string
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          role?: string
          token?: string
        }
        Relationships: []
      }
      permissions: {
        Row: {
          created_at: string
          description: string | null
          key: string
          label: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          key: string
          label: string
        }
        Update: {
          created_at?: string
          description?: string | null
          key?: string
          label?: string
        }
        Relationships: []
      }
      price_alerts: {
        Row: {
          account_id: string | null
          cheapest_account_id: string | null
          cheapest_unit_price: number | null
          created_at: string
          expense_id: string
          id: string
          line_item_id: string | null
          new_unit_price: number
          pct_change: number | null
          previous_account_id: string | null
          previous_expense_id: string | null
          previous_invoice_date: string | null
          previous_unit_price: number
          product_id: string
          seen: boolean
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          cheapest_account_id?: string | null
          cheapest_unit_price?: number | null
          created_at?: string
          expense_id: string
          id?: string
          line_item_id?: string | null
          new_unit_price: number
          pct_change?: number | null
          previous_account_id?: string | null
          previous_expense_id?: string | null
          previous_invoice_date?: string | null
          previous_unit_price: number
          product_id: string
          seen?: boolean
          vendor_id?: string | null
        }
        Update: {
          account_id?: string | null
          cheapest_account_id?: string | null
          cheapest_unit_price?: number | null
          created_at?: string
          expense_id?: string
          id?: string
          line_item_id?: string | null
          new_unit_price?: number
          pct_change?: number | null
          previous_account_id?: string | null
          previous_expense_id?: string | null
          previous_invoice_date?: string | null
          previous_unit_price?: number
          product_id?: string
          seen?: boolean
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_alerts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_cheapest_account_id_fkey"
            columns: ["cheapest_account_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_line_item_id_fkey"
            columns: ["line_item_id"]
            isOneToOne: false
            referencedRelation: "expense_line_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_previous_account_id_fkey"
            columns: ["previous_account_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_previous_expense_id_fkey"
            columns: ["previous_expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_alerts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          business: string
          created_at: string
          id: string
          name: string
          parent_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business: string
          created_at?: string
          id?: string
          name: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          business?: string
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          category_id: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          photo_path: string | null
          sku: string | null
          sort_order: number
          unit: string | null
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          photo_path?: string | null
          sku?: string | null
          sort_order?: number
          unit?: string | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          category_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          photo_path?: string | null
          sku?: string | null
          sort_order?: number
          unit?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          first_name: string | null
          id: string
          job_title: string | null
          last_name: string | null
          mobile_phone: string | null
          notes: string | null
          phone: string | null
          timezone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          first_name?: string | null
          id: string
          job_title?: string | null
          last_name?: string | null
          mobile_phone?: string | null
          notes?: string | null
          phone?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          first_name?: string | null
          id?: string
          job_title?: string | null
          last_name?: string | null
          mobile_phone?: string | null
          notes?: string | null
          phone?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      push_config: {
        Row: {
          created_at: string
          id: boolean
          private_jwk: NonNullable<Json>
          public_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          private_jwk: NonNullable<Json>
          public_key: string
        }
        Update: {
          created_at?: string
          id?: boolean
          private_jwk?: NonNullable<Json>
          public_key?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      report_automations: {
        Row: {
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          last_run_at: string | null
          name: string
          recipients: NonNullable<Json>
          schedule: NonNullable<Json>
          template: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name: string
          recipients?: NonNullable<Json>
          schedule?: NonNullable<Json>
          template?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name?: string
          recipients?: NonNullable<Json>
          schedule?: NonNullable<Json>
          template?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          created_at: string
          permission_key: string
          role_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          permission_key: string
          role_name: string
        }
        Update: {
          created_at?: string
          permission_key?: string
          role_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["key"]
          },
        ]
      }
      sender_profiles: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      technicians: {
        Row: {
          city: string | null
          created_at: string
          id: string
          percentage: number | null
          phone_number: string | null
          pincode: string | null
          report_email: string | null
          tech_name: string
          updated_at: string
          user_id: string | null
          w9_path: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          percentage?: number | null
          phone_number?: string | null
          pincode?: string | null
          report_email?: string | null
          tech_name: string
          updated_at?: string
          user_id?: string | null
          w9_path?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          percentage?: number | null
          phone_number?: string | null
          pincode?: string | null
          report_email?: string | null
          tech_name?: string
          updated_at?: string
          user_id?: string | null
          w9_path?: string | null
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          prefs: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          prefs?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          prefs?: NonNullable<Json>
          updated_at?: string
          user_id?: string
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
        ComputedFields: never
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
      vendors: {
        Row: {
          aliases: string[]
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          tax_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          tax_id?: string | null
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          tax_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      w9_details: {
        Row: {
          address: string
          business_name: string
          city: string
          entity_id: string
          entity_type: string
          state: string
          tax_id: string
          tax_id_type: string
          zip: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          business_name?: string
          city?: string
          entity_id: string
          entity_type: string
          state?: string
          tax_id?: string
          tax_id_type?: string
          zip?: string
        }
        Update: {
          address?: string
          business_name?: string
          city?: string
          entity_id?: string
          entity_type?: string
          state?: string
          tax_id?: string
          tax_id_type?: string
          zip?: string
        }
        Relationships: []
      }
    }
    Views: {
      product_cost_by_account: {
        Row: {
          account_id: string | null
          account_name: string | null
          high_cost: number | null
          last_cost: number | null
          last_purchase_date: string | null
          low_cost: number | null
          product_id: string | null
          times_bought: number | null
          vendor_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "expense_line_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "expense_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      can_record_invoice_payment: { Args: { _doc: string }; Returns: boolean }
      can_view_all_jobs: { Args: { _user_id: string }; Returns: boolean }
      current_user_tech_name: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      has_permission: {
        Args: { _key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      home_jobs: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string | null
          cc_fee: number | null
          check_no: string | null
          client_id: string | null
          co_parts: number | null
          comp_type: string | null
          company: string | null
          company_1: string | null
          company_id: string | null
          completed_at_date: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          deposit_amount: number | null
          deposit_check_no: string | null
          deposit_date: string | null
          deposit_payment_method: string | null
          deposit_received: boolean
          extra_fields: NonNullable<Json>
          id: string
          installer_id: string | null
          installer_name: string | null
          job_date: string | null
          job_time: string | null
          job_time_end: string | null
          job_type: string | null
          manual_percentage: number | null
          maps: string | null
          marketer_collected: boolean
          marketer_fixed_amount: number
          marketer_pay_mode: string
          notes: string | null
          notified_at: string | null
          notified_lead_minutes: number[]
          notify_channels: string[]
          notify_enabled: boolean
          notify_lead_minutes: number
          notify_lead_minutes_list: number[]
          office_fixed_amount: number
          office_parts: number | null
          office_pay_mode: string
          paid: boolean | null
          parts: number | null
          payment: string | null
          phone_no: string | null
          pickup_door_center_id: string | null
          po_number: string | null
          price: number | null
          scheduled_completion_date: string | null
          status: string | null
          tech_fixed_amount: number
          tech_name: string | null
          tech_pay_mode: string
          tip: number | null
          total_marketer: number | null
          total_office: number | null
          total_tech: number | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      is_authenticated: { Args: Record<PropertyKey, never>; Returns: boolean }
      lookup_tech_by_pincode: {
        Args: { _pin: string }
        Returns: {
          id: string
          tech_name: string
        }[]
      }
      mfa_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      revoke_user_sessions: { Args: { _user_id: string }; Returns: undefined }
      tech_assigned_photo: { Args: { _path: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "manager" | "user" | "tech"
      expense_status: "draft" | "confirmed" | "attached"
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
      app_role: ["admin", "manager", "user", "tech"],
      expense_status: ["draft", "confirmed", "attached"],
    },
  },
} as const
