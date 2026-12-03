// Shape of one leave request as the HR Leaves page loads it (leaves row + the employee's name).
export type LeaveRecord = {
  id: string
  technician_id?: string
  start_date: string
  end_date: string
  leave_type: string
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  attachment_url?: string | null
  rejection_reason?: string | null
  /** Days of this vacation leave HR took from sick credits (28 Nov) */
  sick_days?: number
  /** The Coordinator asked HR to decide first: a job is waiting (3 Dec) */
  coordinator_asked_at?: string | null
  coordinator_asked_for?: string | null
  profiles?: {
    full_name?: string
    role?: string
  }
}

export type LeaveFilter = 'pending' | 'approved' | 'rejected' | 'all'

export function applicantName(leave: LeaveRecord) {
  return leave.profiles?.full_name || 'Employee'
}
