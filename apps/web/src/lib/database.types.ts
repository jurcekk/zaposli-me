
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "applications": {
                  Row: {
                    "applied_at": string | null,"company_name": string,"cover_letter_id": string | null,"created_at": string,"id": string,"job_id": string | null,"notes": string | null,"position": number,"remind_at": string | null,"reminded_at": string | null,"resume_version_id": string | null,"status": Database["public"]['Enums']["application_status"],"title": string,"updated_at": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"company_name": string,"cover_letter_id"?: string | null,"created_at"?: string,"id"?: string,"job_id"?: string | null,"notes"?: string | null,"position"?: number,"remind_at"?: string | null,"reminded_at"?: string | null,"resume_version_id"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"title": string,"updated_at"?: string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "applied_at"?: string | null,"company_name"?: string,"cover_letter_id"?: string | null,"created_at"?: string,"id"?: string,"job_id"?: string | null,"notes"?: string | null,"position"?: number,"remind_at"?: string | null,"reminded_at"?: string | null,"resume_version_id"?: string | null,"status"?: Database["public"]['Enums']["application_status"],"title"?: string,"updated_at"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "applications_cover_letter_id_fkey"
      columns: ["cover_letter_id"]
isOneToOne: false
      referencedRelation: "cover_letters"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_resume_version_id_fkey"
      columns: ["resume_version_id"]
isOneToOne: false
      referencedRelation: "resume_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"ats_checks": {
                  Row: {
                    "company_name": string | null,"created_at": string,"id": string,"job_text": string,"job_title": string | null,"result": NonNullable<Json>,"resume_id": string | null,"score": number,"source_url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_name"?: string | null,"created_at"?: string,"id"?: string,"job_text": string,"job_title"?: string | null,"result": NonNullable<Json>,"resume_id"?: string | null,"score": number,"source_url"?: string | null,"user_id": string
                  }
                  Update: {
                    "company_name"?: string | null,"created_at"?: string,"id"?: string,"job_text"?: string,"job_title"?: string | null,"result"?: NonNullable<Json>,"resume_id"?: string | null,"score"?: number,"source_url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ats_checks_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_messages": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"id": string,"role": string,"thread_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"created_at"?: string,"id"?: string,"role": string,"thread_id": string,"user_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"role"?: string,"thread_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_messages_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "chat_threads"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_threads": {
                  Row: {
                    "created_at": string,"id": string,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"companies": {
                  Row: {
                    "careers_checked_at": string | null,"careers_error": string | null,"careers_hash": string | null,"careers_searched_at": string | null,"careers_url": string | null,"careers_url_source": string | null,"created_at": string,"id": string,"name": string,"notes": string | null,"profile_checked_at": string | null,"slug": string,"source": string | null,"source_url": string | null,"status": Database["public"]['Enums']["company_status"],"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "careers_checked_at"?: string | null,"careers_error"?: string | null,"careers_hash"?: string | null,"careers_searched_at"?: string | null,"careers_url"?: string | null,"careers_url_source"?: string | null,"created_at"?: string,"id"?: string,"name": string,"notes"?: string | null,"profile_checked_at"?: string | null,"slug": string,"source"?: string | null,"source_url"?: string | null,"status"?: Database["public"]['Enums']["company_status"],"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "careers_checked_at"?: string | null,"careers_error"?: string | null,"careers_hash"?: string | null,"careers_searched_at"?: string | null,"careers_url"?: string | null,"careers_url_source"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"profile_checked_at"?: string | null,"slug"?: string,"source"?: string | null,"source_url"?: string | null,"status"?: Database["public"]['Enums']["company_status"],"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cover_letters": {
                  Row: {
                    "company_name": string | null,"content": string,"created_at": string,"id": string,"job_id": string | null,"job_title": string | null,"language": string,"length": string,"resume_id": string | null,"tone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_name"?: string | null,"content": string,"created_at"?: string,"id"?: string,"job_id"?: string | null,"job_title"?: string | null,"language"?: string,"length"?: string,"resume_id"?: string | null,"tone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "company_name"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"job_id"?: string | null,"job_title"?: string | null,"language"?: string,"length"?: string,"resume_id"?: string | null,"tone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cover_letters_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cover_letters_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"crawl_runs": {
                  Row: {
                    "error": string | null,"finished_at": string | null,"id": string,"source": string,"started_at": string,"stats": NonNullable<Json>,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"finished_at"?: string | null,"id"?: string,"source": string,"started_at"?: string,"stats"?: NonNullable<Json>,"status"?: string
                  }
                  Update: {
                    "error"?: string | null,"finished_at"?: string | null,"id"?: string,"source"?: string,"started_at"?: string,"stats"?: NonNullable<Json>,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_prefs": {
                  Row: {
                    "digest": Database["public"]['Enums']["digest_frequency"],"last_sent_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "digest"?: Database["public"]['Enums']["digest_frequency"],"last_sent_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "digest"?: Database["public"]['Enums']["digest_frequency"],"last_sent_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"job_links": {
                  Row: {
                    "external_id": string | null,"first_seen_at": string,"id": string,"job_id": string,"last_seen_at": string,"source": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "external_id"?: string | null,"first_seen_at"?: string,"id"?: string,"job_id": string,"last_seen_at"?: string,"source": string,"url": string
                  }
                  Update: {
                    "external_id"?: string | null,"first_seen_at"?: string,"id"?: string,"job_id"?: string,"last_seen_at"?: string,"source"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_links_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "benefits": (string)[],"category": Database["public"]['Enums']["job_category"],"cities": (string)[],"company_id": string | null,"company_name": string,"created_at": string,"embedding": string | null,"fingerprint": string,"first_seen_at": string,"id": string,"is_active": boolean,"is_hidden": boolean,"language": string,"last_seen_at": string,"missed_runs": number,"nice_to_have": (string)[],"posted_at": string | null,"remote_abroad": boolean,"requirements": (string)[],"responsibilities": (string)[],"salary_currency": string | null,"salary_max": number | null,"salary_min": number | null,"salary_period": string | null,"salary_type": string | null,"search_text": string | null,"seniority": Database["public"]['Enums']["seniority"],"slug": string,"summary": string | null,"technologies": (string)[],"title": string,"updated_at": string,"valid_through": string | null,"work_mode": Database["public"]['Enums']["work_mode"] | null,"salary_eur_month": number | null
                  }
                  ComputedFields: "salary_eur_month"
                  Insert: {
                    "benefits"?: (string)[],"category"?: Database["public"]['Enums']["job_category"],"cities"?: (string)[],"company_id"?: string | null,"company_name": string,"created_at"?: string,"embedding"?: string | null,"fingerprint": string,"first_seen_at"?: string,"id"?: string,"is_active"?: boolean,"is_hidden"?: boolean,"language"?: string,"last_seen_at"?: string,"missed_runs"?: number,"nice_to_have"?: (string)[],"posted_at"?: string | null,"remote_abroad"?: boolean,"requirements"?: (string)[],"responsibilities"?: (string)[],"salary_currency"?: string | null,"salary_max"?: number | null,"salary_min"?: number | null,"salary_period"?: string | null,"salary_type"?: string | null,"search_text"?: never,"seniority"?: Database["public"]['Enums']["seniority"],"slug": string,"summary"?: string | null,"technologies"?: (string)[],"title": string,"updated_at"?: string,"valid_through"?: string | null,"work_mode"?: Database["public"]['Enums']["work_mode"] | null
                  }
                  Update: {
                    "benefits"?: (string)[],"category"?: Database["public"]['Enums']["job_category"],"cities"?: (string)[],"company_id"?: string | null,"company_name"?: string,"created_at"?: string,"embedding"?: string | null,"fingerprint"?: string,"first_seen_at"?: string,"id"?: string,"is_active"?: boolean,"is_hidden"?: boolean,"language"?: string,"last_seen_at"?: string,"missed_runs"?: number,"nice_to_have"?: (string)[],"posted_at"?: string | null,"remote_abroad"?: boolean,"requirements"?: (string)[],"responsibilities"?: (string)[],"salary_currency"?: string | null,"salary_max"?: number | null,"salary_min"?: number | null,"salary_period"?: string | null,"salary_type"?: string | null,"search_text"?: never,"seniority"?: Database["public"]['Enums']["seniority"],"slug"?: string,"summary"?: string | null,"technologies"?: (string)[],"title"?: string,"updated_at"?: string,"valid_through"?: string | null,"work_mode"?: Database["public"]['Enums']["work_mode"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_plans": {
                  Row: {
                    "completed_steps": (number)[],"created_at": string,"id": string,"plan": NonNullable<Json>,"resume_id": string | null,"target_role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_steps"?: (number)[],"created_at"?: string,"id"?: string,"plan": NonNullable<Json>,"resume_id"?: string | null,"target_role": string,"user_id": string
                  }
                  Update: {
                    "completed_steps"?: (number)[],"created_at"?: string,"id"?: string,"plan"?: NonNullable<Json>,"resume_id"?: string | null,"target_role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_plans_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "created_at": string,"explanation": NonNullable<Json>,"id": string,"job_id": string,"notified_at": string | null,"resume_id": string,"score": number,"similarity": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"explanation"?: NonNullable<Json>,"id"?: string,"job_id": string,"notified_at"?: string | null,"resume_id": string,"score": number,"similarity"?: number | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"explanation"?: NonNullable<Json>,"id"?: string,"job_id"?: string,"notified_at"?: string | null,"resume_id"?: string,"score"?: number,"similarity"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "consent_cv_processing_at": string | null,"created_at": string,"full_name": string | null,"id": string,"is_admin": boolean,"locale": string,"open_to_remote_abroad": boolean,"preferred_cities": (string)[],"preferred_work_modes": (Database["public"]['Enums']["work_mode"])[],"target_role": string | null,"target_seniority": Database["public"]['Enums']["seniority"] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_cv_processing_at"?: string | null,"created_at"?: string,"full_name"?: string | null,"id": string,"is_admin"?: boolean,"locale"?: string,"open_to_remote_abroad"?: boolean,"preferred_cities"?: (string)[],"preferred_work_modes"?: (Database["public"]['Enums']["work_mode"])[],"target_role"?: string | null,"target_seniority"?: Database["public"]['Enums']["seniority"] | null,"updated_at"?: string
                  }
                  Update: {
                    "consent_cv_processing_at"?: string | null,"created_at"?: string,"full_name"?: string | null,"id"?: string,"is_admin"?: boolean,"locale"?: string,"open_to_remote_abroad"?: boolean,"preferred_cities"?: (string)[],"preferred_work_modes"?: (Database["public"]['Enums']["work_mode"])[],"target_role"?: string | null,"target_seniority"?: Database["public"]['Enums']["seniority"] | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"raw_postings": {
                  Row: {
                    "company_name": string | null,"content_hash": string | null,"content_text": string | null,"external_id": string | null,"fetched_at": string,"id": string,"job_id": string | null,"meta": NonNullable<Json>,"process_error": string | null,"processed_at": string | null,"source": string,"title": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_name"?: string | null,"content_hash"?: string | null,"content_text"?: string | null,"external_id"?: string | null,"fetched_at"?: string,"id"?: string,"job_id"?: string | null,"meta"?: NonNullable<Json>,"process_error"?: string | null,"processed_at"?: string | null,"source": string,"title"?: string | null,"url": string
                  }
                  Update: {
                    "company_name"?: string | null,"content_hash"?: string | null,"content_text"?: string | null,"external_id"?: string | null,"fetched_at"?: string,"id"?: string,"job_id"?: string | null,"meta"?: NonNullable<Json>,"process_error"?: string | null,"processed_at"?: string | null,"source"?: string,"title"?: string | null,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "raw_postings_job_fk"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"resume_reviews": {
                  Row: {
                    "categories": NonNullable<Json>,"checks": NonNullable<Json>,"created_at": string,"id": string,"locale": string | null,"model": string | null,"overall": number,"resume_id": string,"strengths": NonNullable<Json>,"suggestions": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categories": NonNullable<Json>,"checks"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"locale"?: string | null,"model"?: string | null,"overall": number,"resume_id": string,"strengths"?: NonNullable<Json>,"suggestions": NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "categories"?: NonNullable<Json>,"checks"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"locale"?: string | null,"model"?: string | null,"overall"?: number,"resume_id"?: string,"strengths"?: NonNullable<Json>,"suggestions"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resume_reviews_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"resume_versions": {
                  Row: {
                    "changes": NonNullable<Json>,"created_at": string,"data": NonNullable<Json>,"id": string,"job_id": string | null,"job_title": string | null,"language": string | null,"resume_id": string,"template": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changes"?: NonNullable<Json>,"created_at"?: string,"data": NonNullable<Json>,"id"?: string,"job_id"?: string | null,"job_title"?: string | null,"language"?: string | null,"resume_id": string,"template"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "changes"?: NonNullable<Json>,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"job_id"?: string | null,"job_title"?: string | null,"language"?: string | null,"resume_id"?: string,"template"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resume_versions_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resume_versions_resume_id_fkey"
      columns: ["resume_id"]
isOneToOne: false
      referencedRelation: "resumes"
      referencedColumns: ["id"]
    }
                  ]
                },"resumes": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"embedding": string | null,"file_facts": NonNullable<Json>,"file_path": string | null,"file_type": string | null,"id": string,"is_primary": boolean,"language": string | null,"raw_text": string | null,"role_category": Database["public"]['Enums']["job_category"] | null,"seniority": Database["public"]['Enums']["seniority"] | null,"source": string,"template": string,"title": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"embedding"?: string | null,"file_facts"?: NonNullable<Json>,"file_path"?: string | null,"file_type"?: string | null,"id"?: string,"is_primary"?: boolean,"language"?: string | null,"raw_text"?: string | null,"role_category"?: Database["public"]['Enums']["job_category"] | null,"seniority"?: Database["public"]['Enums']["seniority"] | null,"source"?: string,"template"?: string,"title"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"embedding"?: string | null,"file_facts"?: NonNullable<Json>,"file_path"?: string | null,"file_type"?: string | null,"id"?: string,"is_primary"?: boolean,"language"?: string | null,"raw_text"?: string | null,"role_category"?: Database["public"]['Enums']["job_category"] | null,"seniority"?: Database["public"]['Enums']["seniority"] | null,"source"?: string,"template"?: string,"title"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subscriptions": {
                  Row: {
                    "current_period_end": string | null,"plan": string,"provider": string,"provider_customer_id": string | null,"provider_subscription_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_period_end"?: string | null,"plan"?: string,"provider"?: string,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "current_period_end"?: string | null,"plan"?: string,"provider"?: string,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"usage_events": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "immutable_unaccent_lower":
{ Args: { "value": string }; Returns: string
                           },
"job_search_text":
{ Args: { "company_name": string,"summary": string,"technologies": (string)[],"title": string }; Returns: string
                           },
"match_jobs":
{ Args: { "filter_cities"?: (string)[],"filter_include_remote"?: boolean,"filter_since"?: string,"match_count"?: number,"query_embedding": string }; Returns: {
              "job_id": string,"similarity": number
            }[]
                           },
"salary_eur_month":
{ Args: { "j": Omit<Database["public"]['Tables']["jobs"]['Row'], Database["public"]['Tables']["jobs"]['ComputedFields']> }; Returns: number
                           },
"salary_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": Database["public"]['Enums']["job_category"],"median": number,"salary_type": string,"sample_size": number,"seniority": Database["public"]['Enums']["seniority"]
            }[]
                           },
"salary_sample_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"salary_stats":
{ Args: { "p_category"?: Database["public"]['Enums']["job_category"],"p_city"?: string,"p_seniority"?: Database["public"]['Enums']["seniority"] }; Returns: {
              "median": number,"p25": number,"p75": number,"salary_type": string,"sample_size": number
            }[]
                           },
"top_technologies":
{ Args: { "p_category"?: Database["public"]['Enums']["job_category"],"p_limit"?: number }; Returns: {
              "job_count": number,"technology": string
            }[]
                           }
          }
          Enums: {
            "application_status": "saved"|"applied"|"interview"|"offer"|"rejected","company_status": "suggested"|"approved"|"excluded","digest_frequency": "off"|"daily"|"weekly","job_category": "frontend"|"backend"|"fullstack"|"mobile"|"devops_cloud"|"data"|"ml_ai"|"qa"|"security"|"embedded"|"game_dev"|"product_project"|"design_ux"|"other_tech","seniority": "intern"|"junior"|"mid"|"senior"|"lead"|"unknown","work_mode": "onsite"|"hybrid"|"remote"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "application_status": ["saved", "applied", "interview", "offer", "rejected"],"company_status": ["suggested", "approved", "excluded"],"digest_frequency": ["off", "daily", "weekly"],"job_category": ["frontend", "backend", "fullstack", "mobile", "devops_cloud", "data", "ml_ai", "qa", "security", "embedded", "game_dev", "product_project", "design_ux", "other_tech"],"seniority": ["intern", "junior", "mid", "senior", "lead", "unknown"],"work_mode": ["onsite", "hybrid", "remote"]
          }
        }
} as const
