export interface DashboardData {
  currency: string;
  totalProjects: number; activeProjects: number; totalTasks: number; completedTasks: number; overdueTasks: number;
  taskStatus: { name: string; value: number; color: string }[];
  activity: { date: string; label: string; tasks: number }[];
  billing: { month: string; invoiced: number; paid: number }[] | null;
  financials: { paid: number; outstanding: number } | null;
  projects: { id: string; name: string; status: 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED'; deadline: string | null; taskCount: number; doneCount: number }[];
  upcomingTasks: { id: string; title: string; priority: string; status: string; projectId: string; dueDate: string | null }[];
  recentInvoices: { id: string; number: string; total: number; currency: string; status: 'DRAFT' | 'SENT' | 'VIEWED' | 'PAID' | 'OVERDUE' | 'CANCELLED'; clientName: string }[];
}
