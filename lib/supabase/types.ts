export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Role = "admin" | "teacher" | "student";
export type BrandingScope = "landing" | "admin" | "student";
export type ProfileStatus = "pending" | "approved" | "rejected";
export type ApplicationStatus = "pending" | "approved" | "rejected";
export type EnrollmentStatus = "active" | "completed" | "dropped";
export type TaskStatus = "pending" | "in_progress" | "submitted" | "reviewed" | "revision_required" | "rejected";
export type TaskWorkflowType = "assigned" | "daily" | "project";
export type ResourceType = "video" | "google_doc" | "google_sheet" | "image" | "github" | "custom";
export type SubmissionStatus = "submitted" | "reviewed" | "revision_required" | "rejected";
export type CourseStatus = "active" | "inactive";
export type GenericStatus = "active" | "inactive";
export type ProductBadge = "premium" | "hot" | "new" | "free" | "paid";
export type TraineeStatus = "active" | "completed" | "pending" | "dropped";
export type HelpingVideoStatus = "active" | "inactive";
export type ClientHuntSpecialization =
  | "web_development"
  | "app_development"
  | "seo"
  | "gmb"
  | "social_media_marketing"
  | "automation"
  | "ecommerce"
  | "other";
export type ClientHuntLeadStatus = "pending" | "approved" | "rejected" | "duplicate";
export type PublicClientHuntService = "website_development" | "chatbot" | "mobile_app" | "social_media_marketing" | "seo" | "ecommerce" | "automation" | "other";
export type SocialReactionType = "support" | "insightful" | "celebrate";

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  github_url: string | null;
  linkedin_url: string | null;
  facebook_url: string | null;
  indeed_url: string | null;
  weak_areas: string | null;
  next_focus: string | null;
  follow_up_date: string | null;
  client_hunting_specialization: ClientHuntSpecialization | null;
  client_hunting_daily_target: number | null;
  role: Role;
  status: ProfileStatus;
  admin_status: "approved" | "active" | "completed" | "inactive" | null;
  daily_task_limit: number | null;
  social_media_drive_folder_url: string | null;
  is_fee_blocked?: boolean;
  fee_block_reason?: string | null;
  fee_blocked_at?: string | null;
  created_at: string;
};

export type SocialMediaSetting = {
  id: boolean;
  weekly_target: number;
  updated_by: string | null;
  updated_at: string;
};

export type SocialMediaPost = {
  id: string;
  student_id: string;
  url: string;
  platform: string;
  title: string | null;
  description: string | null;
  image_url: string | null;
  site_name: string | null;
  submitted_at: string;
  created_at: string;
};

export type SocialMediaReaction = {
  id: string;
  post_id: string;
  user_id: string;
  reaction_type: SocialReactionType;
  created_at: string;
};

export type UserPermission = {
  id: string;
  user_id: string;
  permission_key: string;
  enabled: boolean;
  granted_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CourseCategory = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
};

export type Course = {
  id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  duration: string | null;
  level: string | null;
  status: CourseStatus;
  created_at: string;
};

export type Application = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  course_id: string | null;
  message: string | null;
  status: ApplicationStatus;
  created_at: string;
};

export type Enrollment = {
  id: string;
  student_id: string;
  course_id: string;
  status: EnrollmentStatus;
  progress_percentage: number;
  final_score: number;
  target_tasks: number;
  completed_at: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  course_id: string;
  student_id: string;
  workflow_type: TaskWorkflowType;
  title: string;
  description: string | null;
  deadline: string | null;
  max_score: number;
  status: TaskStatus;
  created_at: string;
};

export type TaskResource = {
  id: string;
  task_id: string;
  resource_type: ResourceType;
  title: string | null;
  url: string;
  created_at: string;
};

export type Submission = {
  id: string;
  task_id: string;
  student_id: string;
  explanation: string | null;
  github_url: string | null;
  google_doc_url: string | null;
  google_sheet_url: string | null;
  image_url: string | null;
  youtube_url: string | null;
  proof_url: string | null;
  proof_links?: string[] | null;
  status: SubmissionStatus;
  score: number;
  feedback: string | null;
  submitted_at: string;
  reviewed_at: string | null;
};

export type ProgressReport = {
  id: string;
  student_id: string;
  course_id: string;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  average_score: number;
  progress_percentage: number;
  target_tasks: number;
  updated_at: string;
};

export type TeacherCourseAssignment = {
  id: string;
  teacher_id: string;
  course_id: string;
  assigned_by: string | null;
  created_at: string;
};

export type CourseTopic = {
  id: string;
  course_id: string;
  day_number: number;
  title: string;
  english_video: string | null;
  urdu_video: string | null;
  practice_project: string | null;
  created_at: string;
};

export type CourseProject = {
  id: string;
  course_id: string;
  title: string;
  description: string;
  level: string;
  created_at: string;
};

export type StudentFeeStatus = "pending" | "paid" | "partial" | "overdue" | "waived";

export type StudentFeeRecord = {
  id: string;
  student_id: string;
  enrollment_id: string | null;
  course_id: string;
  month_key: string;
  amount_due: number;
  amount_paid: number;
  due_date: string | null;
  paid_at: string | null;
  status: StudentFeeStatus;
  payment_method: string | null;
  notes: string | null;
  blocked: boolean;
  blocked_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CompletedStudent = {
  id: string;
  student_id: string;
  course_id: string;
  final_score: number;
  progress_percentage: number;
  is_public: boolean;
  completion_type: "automatic" | "forced";
  completed_at: string;
};

export type InternshipLetterGender = "Male" | "Female";

export type InternshipLetter = {
  id: string;
  student_name: string;
  father_name: string;
  gender: InternshipLetterGender;
  student_id: string;
  internship_role: string;
  joining_date: string;
  completion_date: string;
  attendance_marks: number;
  technical_marks: number;
  total_marks: number;
  letter_date: string;
  hr_manager_name: string | null;
  hr_email: string | null;
  hr_contact_number: string | null;
  ceo_name: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PromotionalPopup = {
  id: string;
  title: string;
  message: string;
  image_url: string | null;
  show_on: "landing" | "student" | "both";
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminMailSettings = {
  id: string;
  admin_user_id: string | null;
  admin_email: string;
  send_registration_alerts: boolean;
  send_daily_pending_summary: boolean;
  daily_summary_time: string;
  timezone: string;
  last_daily_summary_sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type EmailNotificationLog = {
  id: string;
  email_type: string;
  recipient_email: string;
  status: "sent" | "failed";
  payload: Json | null;
  error_message: string | null;
  sent_at: string;
};

export type FeedbackAudienceType = "student" | "client";
export type FeedbackStatus = "pending" | "approved" | "rejected";

export type FeedbackEntry = {
  id: string;
  audience_type: FeedbackAudienceType;
  category: string;
  name: string;
  email: string | null;
  phone: string | null;
  rating: number;
  title: string | null;
  message: string;
  status: FeedbackStatus;
  reviewer_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminNotificationSettings = {
  id: string;
  admin_user_id: string | null;
  whatsapp_number: string;
  registration_alert_enabled: boolean;
  pending_task_alert_enabled: boolean;
  pending_task_alert_time: string;
  pending_task_alert_timezone: string;
  pending_task_alert_frequency: "daily";
  registration_message_template: string;
  pending_summary_message_template: string;
  approved_student_message_template: string;
  last_pending_task_alert_sent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type WhatsAppNotificationLog = {
  id: string;
  recipient_number: string;
  alert_type: string;
  template_name: string | null;
  message_body: string | null;
  status: "queued" | "sent" | "failed";
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
};

export type Announcement = {
  id: string;
  title: string;
  message: string;
  priority: "low" | "normal" | "high" | "urgent";
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type TeamMember = {
  id: string;
  profile_id?: string | null;
  name: string;
  role: string;
  department: string | null;
  image_url: string | null;
  image_github_path?: string | null;
  image_github_url?: string | null;
  image_cdn_url?: string | null;
  portfolio_url: string | null;
  github_url?: string | null;
  linkedin_url?: string | null;
  is_leadership?: boolean;
  email: string | null;
  phone: string | null;
  skills: string[] | null;
  bio: string | null;
  reports_to: string | null;
  status: GenericStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type AiAssistantSettings = {
  id: boolean;
  provider: "gemini";
  api_key: string | null;
  model: string;
  enabled: boolean;
  assistant_name: string;
  welcome_message: string;
  system_instructions: string | null;
  validation_status: "not_tested" | "active" | "invalid" | "error";
  last_error: string | null;
  last_checked_at: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};
export type DeepSeekAssistantSettings = {
  id: boolean;
  api_key: string | null;
  model: string;
  enabled: boolean;
  system_instructions: string | null;
  validation_status: "not_tested" | "active" | "invalid" | "error";
  last_error: string | null;
  last_checked_at: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};
export type MistralAssistantSettings = {
  id: boolean;
  api_key: string | null;
  model: string;
  enabled: boolean;
  system_instructions: string | null;
  validation_status: "not_tested" | "active" | "invalid" | "error";
  last_error: string | null;
  last_checked_at: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};
export type Product = {
  id: string;
  name: string;
  category: string;
  image_url: string | null;
  image_github_path?: string | null;
  image_github_url?: string | null;
  image_cdn_url?: string | null;
  short_description: string | null;
  full_description: string | null;
  price_or_access_type: string | null;
  badge: ProductBadge;
  product_link: string | null;
  features: string[] | null;
  gallery_urls?: string[] | null;
  related_links?: string[] | null;
  video_url?: string | null;
  show_in_branding?: boolean;
  source_project_id?: string | null;
  student_name?: string | null;
  /** Admin-controlled SEO fields — optional, auto-generated when null */
  slug?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  seo_keywords?: string[] | null;
  status: GenericStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type Service = {
  id: string;
  title: string;
  slug: string;
  category: string;
  icon: string;
  short_description: string;
  description: string;
  highlights: string[];
  cta_label: string;
  cta_link: string;
  featured: boolean;
  status: GenericStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type StudentProject = {
  id: string;
  student_id: string;
  course_id: string | null;
  title: string;
  category: string;
  short_description: string | null;
  full_description: string | null;
  github_url: string;
  live_url: string | null;
  image_urls: string[];
  technologies: string[];
  status: "submitted" | "approved" | "rejected" | "revision_required";
  admin_feedback: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  promoted_product_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Blog = {
  id: string;
  title: string;
  slug: string;
  target_keyword: string | null;
  excerpt: string | null;
  content: string;
  cover_image_url: string | null;
  cover_image_github_path?: string | null;
  cover_image_github_url?: string | null;
  cover_image_cdn_url?: string | null;
  tags: string[] | null;
  seo_title: string | null;
  seo_description: string | null;
  display_order: number;
  published: boolean;
  featured: boolean;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type GoogleDriveSettings = {
  id: boolean;
  refresh_token_encrypted: string | null;
  account_email: string | null;
  folder_id: string | null;
  folder_name: string | null;
  enabled: boolean;
  max_image_mb: number;
  max_video_mb: number;
  connected_at: string | null;
  updated_at: string;
  updated_by: string | null;
};

export type GoogleFormProjectSettings = {
  id: boolean;
  enabled: boolean;
  form_url: string | null;
  title: string;
  instructions: string | null;
  updated_at: string;
  updated_by: string | null;
};

export type ProjectSubmissionSettings = {
  id: boolean;
  shared_folder_enabled: boolean;
  shared_folder_url: string | null;
  shared_folder_instructions: string | null;
  updated_at: string;
  updated_by: string | null;
};

export type Trainee = {
  id: string;
  name: string;
  email: string;
  course_id: string | null;
  enrollment_id: string | null;
  university?: string | null;
  training_duration?: string | null;
  assigned_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  progress_percentage: number;
  status: TraineeStatus;
  created_at: string;
  updated_at: string;
};

export type HelpingVideo = {
  id: string;
  course_id: string | null;
  is_must_watch: boolean;
  title: string;
  youtube_url: string;
  description: string | null;
  status: HelpingVideoStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type ManualEnrollment = {
  id: string;
  full_name: string;
  father_name: string | null;
  email: string | null;
  phone: string | null;
  course_name: string;
  internship_role: string | null;
  joining_date: string | null;
  completion_date: string | null;
  final_score: number;
  grade: string | null;
  attendance_marks: number;
  technical_marks: number;
  total_marks: number;
  certificate_issued: boolean;
  show_on_completed_page: boolean;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ManualEnrollmentComment = {
  id: string;
  enrollment_id: string;
  commenter_email: string;
  commenter_name: string;
  comment: string;
  created_at: string;
};

export type AdminSignatureSettings = {
  id: string;
  admin_user_id: string | null;
  signature_url: string | null;
  stamp_url: string | null;
  hr_signature_url: string | null;
  updated_at: string;
};

export type BrandingSettings = {
  id: string;
  scope: BrandingScope;
  logo_url: string | null;
  background_color: string;
  surface_color: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  updated_by: string | null;
  updated_at: string;
  created_at: string;
};

export type BrandingSettingsSnapshot = Omit<BrandingSettings, "id"> & {
  id: string | null;
};

export type SoftwareHouse = {
  id: string;
  name: string;
  tagline: string | null;
  logo_url: string | null;
  watermark_url: string | null;
  website_url: string | null;
  facebook_url: string | null;
  phone: string | null;
  phone2: string | null;
  email: string | null;
  address: string | null;
  hr_manager_name: string | null;
  hr_email: string | null;
  hr_contact_number: string | null;
  ceo_name: string | null;
  head_signature_url: string | null;
  digital_stamp_url: string | null;
  digital_stamp_size: number;
  header_color1: string | null;
  header_color2: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
};

export type CompletedStudentShowcase = {
  id: string;
  student_id: string;
  course_id: string;
  student_name: string | null;
  student_email?: string | null;
  course_name: string | null;
  final_score: number | null;
  progress_percentage: number | null;
  completed_at: string | null;
};

export type SimpleCertificate = {
  id: string;
  roll_number: string;
  student_name: string;
  course_name: string;
  duration_weeks: number;
  start_date: string;
  end_date: string;
  software_house_id: string | null;
  software_house_name: string;
  logo_url: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  primary_color: string;
  secondary_color: string;
  text_color: string;
  template_style: "modern" | "classic" | "executive" | "minimal" | "geometric" | "prestige" | "royal" | "aurora" | "corporate" | "ribbon" | "midnight" | "wave";
  punctuality_percentage: number;
  task_completion_percentage: number;
  project_involvement_percentage: number;
  software_house_name_position_x: number;
  software_house_name_position_y: number;
  logo_size: number;
  signature_url: string | null;
  digital_stamp_url: string | null;
  digital_stamp_size: number;
  digital_stamp_opacity: number;
  digital_stamp_offset_x: number;
  hr_email: string | null;
  hr_contact_number: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ClientHuntScenario = {
  id: string;
  title: string;
  description: string | null;
  specialization: ClientHuntSpecialization | "all";
  target_count: number;
  instructions: string | null;
  scenario_date: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ClientHuntLead = {
  id: string;
  student_id: string;
  scenario_id: string | null;
  specialization: ClientHuntSpecialization;
  target_areas: ClientHuntSpecialization[] | null;
  client_name: string;
  business_name: string;
  website_url: string | null;
  gmb_url: string | null;
  facebook_page_url: string | null;
  address: string | null;
  phone_number: string | null;
  whatsapp_number: string | null;
  email: string | null;
  note: string | null;
  why_this_client: string | null;
  status: ClientHuntLeadStatus;
  reviewer_notes: string | null;
  duplicate_of_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  submitted_at: string;
  created_at: string;
  updated_at: string;
};

export type PublicClientHuntForm = {
  id: string;
  title: string;
  slug: string;
  short_code: string | null;
  description: string | null;
  is_active: boolean;
  daily_target: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicClientHuntKeyword = {
  id: string;
  form_id: string;
  keyword: string;
  is_active: boolean;
  created_at: string;
};

export type PublicClientHuntSubmission = {
  id: string;
  form_id: string;
  keyword_id: string | null;
  keyword_snapshot: string;
  submitter_name: string;
  submitter_phone: string;
  client_name: string | null;
  website_url: string;
  client_gmb_url: string | null;
  client_phone: string | null;
  client_has_whatsapp: boolean | null;
  service_required: PublicClientHuntService;
  services_required: PublicClientHuntService[];
  notes: string | null;
  submitted_at: string;
};

export type PublicAIToolForm = {
  id: string;
  title: string;
  slug: string;
  short_code: string | null;
  description: string | null;
  is_active: boolean;
  daily_target: number;
  fields_config?: {
    showName?: boolean;
    showPhone?: boolean;
    showCategory?: boolean;
    showToolName?: boolean;
    showToolUrl?: boolean;
    showBenefits?: boolean;
    showYoutubeUrl?: boolean;
  } | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicAIToolCategory = {
  id: string;
  form_id: string;
  category: string;
  is_active: boolean;
  created_at: string;
};

export type PublicAIToolSubmission = {
  id: string;
  form_id: string;
  category_id: string | null;
  category_snapshot: string;
  submitter_name: string;
  submitter_phone: string;
  tool_name: string;
  tool_url: string;
  benefits: string;
  image_url: string;
  youtube_url: string | null;
  status: "pending" | "approved" | "rejected";
  published_ai_tool_id: string | null;
  submitted_at: string;
};

export type StudentVideo = {
  id: string;
  student_id: string;
  title: string;
  description: string | null;
  video_url: string;
  status: "submitted" | "approved" | "rejected" | "revision_required";
  admin_feedback: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
};

export type StudentActivityDaily = {
  id: string;
  student_id: string;
  activity_date: string;
  first_seen_at: string;
  last_seen_at: string;
  active_seconds: number;
  page_views: number;
  submit_actions: number;
};

export type StudentActivityEvent = {
  id: number;
  student_id: string;
  event_type: "page_view" | "submit";
  path: string;
  label: string | null;
  occurred_at: string;
};

export type AIToolRow = {
  id: string;
  name: string;
  url: string;
  benefits: string;
  image_url: string;
  youtube_url: string | null;
  category: string;
  submitted_by: string | null;
  submitter_email: string | null;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      ai_tools: {
        Row: AIToolRow;
        Insert: Partial<AIToolRow> & { name: string; url: string; category: string; benefits: string; image_url: string };
        Update: Partial<AIToolRow>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      user_permissions: {
        Row: UserPermission;
        Insert: Partial<UserPermission> & { user_id: string; permission_key: string };
        Update: Partial<UserPermission>;
        Relationships: [];
      };
      student_activity_daily: {
        Row: StudentActivityDaily;
        Insert: Partial<StudentActivityDaily> & { student_id: string; activity_date: string };
        Update: Partial<StudentActivityDaily>;
        Relationships: [];
      };
      student_activity_events: {
        Row: StudentActivityEvent;
        Insert: Partial<StudentActivityEvent> & { student_id: string; event_type: "page_view" | "submit"; path: string };
        Update: Partial<StudentActivityEvent>;
        Relationships: [];
      };
      teacher_course_assignments: {
        Row: TeacherCourseAssignment;
        Insert: Partial<TeacherCourseAssignment> & { teacher_id: string; course_id: string };
        Update: Partial<TeacherCourseAssignment>;
        Relationships: [];
      };
      course_categories: {
        Row: CourseCategory;
        Insert: Partial<CourseCategory> & { name: string };
        Update: Partial<CourseCategory>;
        Relationships: [];
      };
      courses: {
        Row: Course;
        Insert: Partial<Course> & { title: string };
        Update: Partial<Course>;
        Relationships: [];
      };
      course_topics: {
        Row: CourseTopic;
        Insert: Partial<CourseTopic> & { course_id: string; day_number: number; title: string };
        Update: Partial<CourseTopic>;
        Relationships: [];
      };
      course_projects: {
        Row: CourseProject;
        Insert: Partial<CourseProject> & { course_id: string; title: string; description: string; level?: string };
        Update: Partial<CourseProject>;
        Relationships: [];
      };
      applications: {
        Row: Application;
        Insert: Partial<Application> & { full_name: string; email: string; phone: string };
        Update: Partial<Application>;
        Relationships: [];
      };
      enrollments: {
        Row: Enrollment;
        Insert: Partial<Enrollment> & { student_id: string; course_id: string };
        Update: Partial<Enrollment>;
        Relationships: [];
      };
      tasks: {
        Row: Task;
        Insert: Partial<Task> & { course_id: string; student_id: string; title: string };
        Update: Partial<Task>;
        Relationships: [];
      };
      task_resources: {
        Row: TaskResource;
        Insert: Partial<TaskResource> & { task_id: string; url: string };
        Update: Partial<TaskResource>;
        Relationships: [];
      };
      submissions: {
        Row: Submission;
        Insert: Partial<Submission> & { task_id: string; student_id: string };
        Update: Partial<Submission>;
        Relationships: [];
      };
      progress_reports: {
        Row: ProgressReport;
        Insert: Partial<ProgressReport> & { student_id: string; course_id: string };
        Update: Partial<ProgressReport>;
        Relationships: [];
      };
      student_fee_records: {
        Row: StudentFeeRecord;
        Insert: Partial<StudentFeeRecord> & { student_id: string; course_id: string; month_key: string };
        Update: Partial<StudentFeeRecord>;
        Relationships: [];
      };
      announcements: {
        Row: Announcement;
        Insert: Partial<Announcement> & { title: string; message: string };
        Update: Partial<Announcement>;
        Relationships: [];
      };
      promotional_popups: {
        Row: PromotionalPopup;
        Insert: Partial<PromotionalPopup> & { title: string; message: string };
        Update: Partial<PromotionalPopup>;
        Relationships: [];
      };
      admin_mail_settings: {
        Row: AdminMailSettings;
        Insert: Partial<AdminMailSettings>;
        Update: Partial<AdminMailSettings>;
        Relationships: [];
      };
      email_notification_logs: {
        Row: EmailNotificationLog;
        Insert: Partial<EmailNotificationLog> & { email_type: string; recipient_email: string };
        Update: Partial<EmailNotificationLog>;
        Relationships: [];
      };
      feedback_entries: {
        Row: FeedbackEntry;
        Insert: Partial<FeedbackEntry> & { audience_type: FeedbackAudienceType; category: string; name: string; message: string };
        Update: Partial<FeedbackEntry>;
        Relationships: [];
      };
      admin_notification_settings: {
        Row: AdminNotificationSettings;
        Insert: Partial<AdminNotificationSettings>;
        Update: Partial<AdminNotificationSettings>;
        Relationships: [];
      };
      whatsapp_notification_logs: {
        Row: WhatsAppNotificationLog;
        Insert: Partial<WhatsAppNotificationLog> & { recipient_number: string; alert_type: string };
        Update: Partial<WhatsAppNotificationLog>;
        Relationships: [];
      };
      team_members: {
        Row: TeamMember;
        Insert: Partial<TeamMember> & { name: string; role: string };
        Update: Partial<TeamMember>;
        Relationships: [];
      };
      student_projects: {
        Row: StudentProject;
        Insert: Partial<StudentProject> & { student_id: string; title: string; category: string; github_url: string };
        Update: Partial<StudentProject>;
        Relationships: [];
      };
      ai_assistant_settings: {
        Row: AiAssistantSettings;
        Insert: Partial<AiAssistantSettings>;
        Update: Partial<AiAssistantSettings>;
        Relationships: [];
      };
      google_drive_settings: {
        Row: GoogleDriveSettings;
        Insert: Partial<GoogleDriveSettings>;
        Update: Partial<GoogleDriveSettings>;
        Relationships: [];
      };
      google_form_project_settings: {
        Row: GoogleFormProjectSettings;
        Insert: Partial<GoogleFormProjectSettings>;
        Update: Partial<GoogleFormProjectSettings>;
        Relationships: [];
      };
      project_submission_settings: {
        Row: ProjectSubmissionSettings;
        Insert: Partial<ProjectSubmissionSettings>;
        Update: Partial<ProjectSubmissionSettings>;
        Relationships: [];
      };
      deepseek_assistant_settings: {
        Row: DeepSeekAssistantSettings;
        Insert: Partial<DeepSeekAssistantSettings>;
        Update: Partial<DeepSeekAssistantSettings>;
        Relationships: [];
      };
      mistral_assistant_settings: {
        Row: MistralAssistantSettings;
        Insert: Partial<MistralAssistantSettings>;
        Update: Partial<MistralAssistantSettings>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: Partial<Product> & { name: string; category: string };
        Update: Partial<Product>;
        Relationships: [];
      };
      services: {
        Row: Service;
        Insert: Partial<Service> & { title: string; slug: string; category: string; short_description: string; description: string };
        Update: Partial<Service>;
        Relationships: [];
      };
      blogs: {
        Row: Blog;
        Insert: Partial<Blog> & { title: string; slug: string; content: string };
        Update: Partial<Blog>;
        Relationships: [];
      };
      trainees: {
        Row: Trainee;
        Insert: Partial<Trainee> & { name: string; email: string };
        Update: Partial<Trainee>;
        Relationships: [];
      };
      helping_videos: {
        Row: HelpingVideo;
        Insert: Partial<HelpingVideo> & { title: string; youtube_url: string };
        Update: Partial<HelpingVideo>;
        Relationships: [];
      };
      helping_video_courses: {
        Row: { video_id: string; course_id: string; created_at: string };
        Insert: { video_id: string; course_id: string; created_at?: string };
        Update: { video_id?: string; course_id?: string; created_at?: string };
        Relationships: [];
      };
      manual_enrollments: {
        Row: ManualEnrollment;
        Insert: Partial<ManualEnrollment> & { full_name: string; course_name: string };
        Update: Partial<ManualEnrollment>;
        Relationships: [];
      };
      manual_enrollment_comments: {
        Row: ManualEnrollmentComment;
        Insert: Partial<ManualEnrollmentComment> & { enrollment_id: string; commenter_email: string; commenter_name: string; comment: string };
        Update: Partial<ManualEnrollmentComment>;
        Relationships: [];
      };
      admin_signature_settings: {
        Row: AdminSignatureSettings;
        Insert: Partial<AdminSignatureSettings>;
        Update: Partial<AdminSignatureSettings>;
        Relationships: [];
      };
      branding_settings: {
        Row: BrandingSettings;
        Insert: Partial<BrandingSettings> & { scope: BrandingScope };
        Update: Partial<BrandingSettings>;
        Relationships: [];
      };
      software_houses: {
        Row: SoftwareHouse;
        Insert: Partial<SoftwareHouse> & { name: string };
        Update: Partial<SoftwareHouse>;
        Relationships: [];
      };
      completed_students: {
        Row: CompletedStudent;
        Insert: Partial<CompletedStudent> & { student_id: string; course_id: string };
        Update: Partial<CompletedStudent>;
        Relationships: [];
      };
      simple_certificates: {
        Row: SimpleCertificate;
        Insert: Partial<SimpleCertificate> & { roll_number: string; student_name: string; course_name: string; start_date: string; end_date: string; software_house_name: string };
        Update: Partial<SimpleCertificate>;
        Relationships: [];
      };
      client_hunt_scenarios: {
        Row: ClientHuntScenario;
        Insert: Partial<ClientHuntScenario> & { title: string; specialization: ClientHuntSpecialization | "all" };
        Update: Partial<ClientHuntScenario>;
        Relationships: [];
      };
      client_hunt_leads: {
        Row: ClientHuntLead;
        Insert:
          Partial<ClientHuntLead> & {
            student_id: string;
            specialization: ClientHuntSpecialization;
            client_name: string;
            business_name: string;
          };
        Update: Partial<ClientHuntLead>;
        Relationships: [];
      };
      public_client_hunt_forms: {
        Row: PublicClientHuntForm;
        Insert: Partial<PublicClientHuntForm> & { title: string; slug: string };
        Update: Partial<PublicClientHuntForm>;
        Relationships: [];
      };
      public_client_hunt_keywords: {
        Row: PublicClientHuntKeyword;
        Insert: Partial<PublicClientHuntKeyword> & { form_id: string; keyword: string };
        Update: Partial<PublicClientHuntKeyword>;
        Relationships: [];
      };
      public_client_hunt_submissions: {
        Row: PublicClientHuntSubmission;
        Insert: Partial<PublicClientHuntSubmission> & { form_id: string; keyword_snapshot: string; submitter_name: string; submitter_phone: string; website_url: string; service_required: PublicClientHuntService };
        Update: Partial<PublicClientHuntSubmission>;
        Relationships: [];
      };
      public_ai_tool_forms: {
        Row: PublicAIToolForm;
        Insert: Partial<PublicAIToolForm> & { title: string; slug: string };
        Update: Partial<PublicAIToolForm>;
        Relationships: [];
      };
      public_ai_tool_categories: {
        Row: PublicAIToolCategory;
        Insert: Partial<PublicAIToolCategory> & { form_id: string; category: string };
        Update: Partial<PublicAIToolCategory>;
        Relationships: [];
      };
      public_ai_tool_submissions: {
        Row: PublicAIToolSubmission;
        Insert: Partial<PublicAIToolSubmission> & { form_id: string; category_snapshot: string; submitter_name: string; submitter_phone: string; tool_name: string; tool_url: string; benefits: string; image_url: string };
        Update: Partial<PublicAIToolSubmission>;
        Relationships: [];
      };
      student_videos: {
        Row: StudentVideo;
        Insert: Partial<StudentVideo> & { student_id: string; title: string; video_url: string };
        Update: Partial<StudentVideo>;
        Relationships: [];
      };
      social_media_settings: {
        Row: SocialMediaSetting;
        Insert: Partial<SocialMediaSetting>;
        Update: Partial<SocialMediaSetting>;
        Relationships: [];
      };
      social_media_posts: {
        Row: SocialMediaPost;
        Insert: Partial<SocialMediaPost> & { student_id: string; url: string; platform: string };
        Update: Partial<SocialMediaPost>;
        Relationships: [];
      };
      social_media_reactions: {
        Row: SocialMediaReaction;
        Insert: Partial<SocialMediaReaction> & { post_id: string; user_id: string; reaction_type: SocialReactionType };
        Update: Partial<SocialMediaReaction>;
        Relationships: [];
      };
      internship_letters: {
        Row: InternshipLetter;
        Insert: Partial<InternshipLetter> & {
          student_name: string;
          father_name: string;
          gender: InternshipLetterGender;
          student_id: string;
          internship_role: string;
          joining_date: string;
          completion_date: string;
        };
        Update: Partial<InternshipLetter>;
        Relationships: [];
      };
    };
    Views: {
      completed_student_showcase: {
        Row: CompletedStudentShowcase;
        Relationships: [];
      };
    };
    Functions: {
      record_student_activity: {
        Args: {
          p_event_type: "page_view" | "submit" | "heartbeat";
          p_path: string;
          p_label?: string | null;
          p_active_seconds?: number;
        };
        Returns: null;
      };
      approve_application: {
        Args: { application_id: string };
        Returns: null;
      };
      can_request_student_access: {
        Args: { target_email: string };
        Returns: boolean;
      };
      has_permission: {
        Args: { target_user_id: string; target_permission_key: string };
        Returns: boolean;
      };
      has_any_permission: {
        Args: { target_user_id: string; target_permission_keys: string[] };
        Returns: boolean;
      };
      reject_application: {
        Args: { application_id: string };
        Returns: null;
      };
      mark_course_completed: {
        Args: { target_student_id: string; target_course_id: string };
        Returns: null;
      };
      refresh_student_progress: {
        Args: { target_student_id: string; target_course_id: string };
        Returns: null;
      };
      submit_task: {
        Args: {
          target_task_id: string;
          submission_explanation: string | null;
          submission_github_url?: string | null;
          submission_google_doc_url?: string | null;
          submission_google_sheet_url?: string | null;
          submission_image_url?: string | null;
          submission_youtube_url?: string | null;
          submission_proof_url?: string | null;
        };
        Returns: null;
      };
      submit_student_task: {
        Args: {
          target_course_id: string;
          task_title: string;
          task_description?: string | null;
          submission_explanation?: string | null;
          submission_github_url?: string | null;
          submission_google_doc_url?: string | null;
          submission_google_sheet_url?: string | null;
          submission_image_url?: string | null;
          submission_youtube_url?: string | null;
          submission_proof_url?: string | null;
          submission_proof_links?: Json | null;
        };
        Returns: string;
      };
      check_client_hunt_duplicate: {
        Args: {
          target_student_id: string;
          target_client_name?: string | null;
          target_business_name?: string | null;
          target_website_url?: string | null;
          target_gmb_url?: string | null;
          target_facebook_page_url?: string | null;
          target_address?: string | null;
          target_phone_number?: string | null;
          target_whatsapp_number?: string | null;
          target_email?: string | null;
        };
        Returns: {
          is_duplicate: boolean;
          match_type: string | null;
          match_value: string | null;
          matched_lead_id: string | null;
        }[];
      };
      submit_client_hunt_lead: {
        Args: {
          target_scenario_id: string | null;
          target_specialization: ClientHuntSpecialization;
          target_client_name: string;
          target_business_name: string;
          target_website_url?: string | null;
          target_gmb_url?: string | null;
          target_facebook_page_url?: string | null;
          target_address?: string | null;
          target_phone_number?: string | null;
          target_whatsapp_number?: string | null;
          target_email?: string | null;
          target_note?: string | null;
          target_why_this_client?: string | null;
          target_target_areas?: ClientHuntSpecialization[] | null;
        };
        Returns: string;
      };
      approve_client_hunt_lead: {
        Args: { target_lead_id: string };
        Returns: null;
      };
      bulk_approve_client_hunt_leads: {
        Args: { target_lead_ids: string[] };
        Returns: number;
      };
      reject_client_hunt_lead: {
        Args: { target_lead_id: string; reviewer_notes?: string | null };
        Returns: null;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
