import { InvoiceStatus } from '../../types/invoice.js';
import { ProjectStatus } from '../../types/project.js';
export interface ClientDashboardData {
  currency: string; totalProjects: number; activeProjects: number; completedProjects: number;
  outstanding: number; paid: number; pendingReviews: number; upcomingMeetingCount: number;
  projects: { id: string; name: string; status: ProjectStatus; deadline: string | null; taskCount: number; doneCount: number; reviewCount: number }[];
  projectStatus: { name: string; value: number; color: string }[];
  reviews: { id: string; title: string; projectId: string; projectName: string }[];
  invoices: { id: string; number: string; total: number; currency: string; status: InvoiceStatus; dueDate: string }[];
  meetings: { id: string; title: string; startTime: string; status: string; project: { name: string } }[];
}
