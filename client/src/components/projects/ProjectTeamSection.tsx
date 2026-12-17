import React, { useMemo, useState } from 'react';
import { Project, ProjectTeamMember } from '../../types/project.js';
import { Users, Mail, Phone, Shield, Crown, Plus, UserMinus } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { OrgMember } from '../../types/member.js';
import { Modal } from '../ui/Modal.js';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { StyledDropdown } from '../ui/StyledDropdown.js';
import { Button } from '../ui/Button.js';
import { useToast } from '../../contexts/ToastContext.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';

export interface ProjectTeamSectionProps {
  project: Project;
}

export const ProjectTeamSection: React.FC<ProjectTeamSectionProps> = ({ project }) => {
  const { user, currentRole, activeOrgId } = useAuth();

  const queryClient = useQueryClient();
  const { success, error } = useToast();
  const [memberToRemove, setMemberToRemove] = useState<ProjectTeamMember | null>(null);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  // If the owner is not already in project.teamMembers, fetch org members to find the owner
  const hasOwnerInProject = (project.teamMembers || []).some((m) => m.role === 'OWNER');

  const { data: orgMembers, isLoading: isLoadingMembers, isError: isMembersError, refetch: refetchMembers } = useQuery({
    queryKey: ['organization', 'members', activeOrgId],
    queryFn: () => api.get<OrgMember[]>('/members'),
    enabled: (!hasOwnerInProject || isAssignOpen) && Boolean(activeOrgId) && currentRole !== 'CLIENT',
  });

  const availableMembers = (orgMembers || []).filter((member) =>
    member.role === 'MEMBER' &&
    !project.teamMembers?.some((assigned) => assigned.user.id === member.user.id) &&
    member.projectId !== project.id && !member.projectIds?.includes(project.id)
  );
  const assignMember = useMutation({
    mutationFn: async () => {
      if (currentRole !== 'OWNER' || !selectedMemberId) throw new Error('Select a team member.');
      const members = await api.get<OrgMember[]>('/members');
      const member = members.find((item) => item.id === selectedMemberId && item.role === 'MEMBER');
      if (!member) throw new Error('This team member is no longer available.');
      const projectIds = [...new Set([...(member.projectIds || []), ...(member.projectId ? [member.projectId] : []), project.id])];
      return api.patch(`/members/${member.id}`, { projectIds });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['project', project.id] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['organization', 'members'] }),
      ]);
      setIsAssignOpen(false);
      setSelectedMemberId('');
      success('Team member assigned to this project.');
    },
  });

  const removeFromProject = useMutation({
    mutationFn: async (target: ProjectTeamMember) => {
      if (currentRole !== 'OWNER' || target.role !== 'MEMBER') throw new Error('Only owners can remove project members.');
      const members = await api.get<OrgMember[]>('/members');
      const member = members.find(item => item.user.id === target.user.id && item.role === 'MEMBER');
      if (!member) throw new Error('This team member is no longer available.');
      const projectIds = [...new Set([...(member.projectIds || []), ...(member.projectId ? [member.projectId] : [])])]
        .filter(id => id !== project.id);
      return api.patch(`/members/${member.id}`, { projectIds });
    },
    onSuccess: async () => {
      await Promise.all(['project', 'projects', 'tasks', 'meetings', 'chat', 'dashboard', 'organization'].map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      setMemberToRemove(null);
      success('Team member removed from this project.');
    },
    onError: err => error(getFriendlyErrorMessage(err)),
  });

  const teamMembers = useMemo(() => {
    const list: ProjectTeamMember[] = [...(project.teamMembers || [])];
    const exists = list.some((m) => m.role === 'OWNER');

    if (!exists) {
      if (currentRole === 'OWNER' && user) {
        list.unshift({
          id: `owner-${user.id}`,
          role: 'OWNER',
          user: {
            id: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            email: user.email,
            phone: null,
            avatarUrl: user.avatarUrl ?? null,
          },
        });
      } else if (orgMembers && orgMembers.length > 0) {
        const ownerMember = orgMembers.find((m) => m.role === 'OWNER');
        if (ownerMember) {
          list.unshift({
            id: ownerMember.id,
            role: 'OWNER',
            user: {
              id: ownerMember.user.id,
              firstName: ownerMember.user.firstName,
              lastName: ownerMember.user.lastName,
              email: ownerMember.user.email,
              phone: ownerMember.user.phone ?? null,
              avatarUrl: ownerMember.user.avatarUrl ?? null,
            },
          });
        }
      }
    }

    // Always sort so OWNER is placed first
    return list.sort((a, b) => {
      if (a.role === 'OWNER' && b.role !== 'OWNER') return -1;
      if (b.role === 'OWNER' && a.role !== 'OWNER') return 1;
      const nameA = `${a.user?.firstName || ''} ${a.user?.lastName || ''}`.trim();
      const nameB = `${b.user?.firstName || ''} ${b.user?.lastName || ''}`.trim();
      return nameA.localeCompare(nameB);
    });
  }, [project.teamMembers, currentRole, user, orgMembers]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-5 py-5 sm:px-6 bg-white text-slate-900 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#535C91] shrink-0">
            <Users className="w-5 h-5 text-[#535C91]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base font-bold text-slate-900 font-heading">
                Assigned Team Members
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-[#535C91] border border-indigo-100">
                {teamMembers.length} {teamMembers.length === 1 ? 'Member' : 'Members'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Team members allocated to work on and deliver this project.
            </p>
          </div>
        </div>
        {currentRole === 'OWNER' && (
          <Button variant="secondary" size="sm" leftIcon={<Plus className="w-4 h-4 text-[#535C91]" />} className="font-bold shadow-sm" onClick={() => { assignMember.reset(); setSelectedMemberId(''); setIsAssignOpen(true); }}>
            Add Team Member
          </Button>
        )}
      </div>

      <Modal isOpen={isAssignOpen && currentRole === 'OWNER'} onClose={() => { if (!assignMember.isPending) setIsAssignOpen(false); }} title="Add Team Member" description={`Assign a workspace team member to ${project.name}.`}>
        <div className="space-y-4">
          {isLoadingMembers ? <p>Loading team members...</p> : isMembersError ? (
            <div role="alert">Unable to load team members. <button onClick={() => refetchMembers()} className="text-blue-600 underline">Try again</button></div>
          ) : availableMembers.length === 0 ? (
            <p className="text-sm text-slate-600">All available team members are already assigned. Add or invite more members from the Team page.</p>
          ) : (
            <div>
              <p className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading mb-1.5">Team member</p>
              <StyledDropdown
                label="Team member"
                value={selectedMemberId}
                onChange={setSelectedMemberId}
                disabled={assignMember.isPending}
                portal
                options={[
                  { value: '', label: 'Select a team member' },
                  ...availableMembers.map((member) => ({
                    value: member.id,
                    label: `${member.user.firstName} ${member.user.lastName} (${member.user.email})`,
                  })),
                ]}
              />
            </div>
          )}
          {assignMember.isError && <p role="alert" className="text-sm text-rose-600">{getFriendlyErrorMessage(assignMember.error)}</p>}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" disabled={assignMember.isPending} onClick={() => setIsAssignOpen(false)}>Cancel</Button>
            <Button disabled={!selectedMemberId || isMembersError || isLoadingMembers} isLoading={assignMember.isPending} onClick={() => assignMember.mutate()}>Assign to Project</Button>
          </div>
        </div>
      </Modal>

      {memberToRemove && <ConfirmDialog isOpen onClose={() => { if (!removeFromProject.isPending) setMemberToRemove(null); }}
        onConfirm={() => removeFromProject.mutate(memberToRemove)} title="Remove from project?"
        message={`Remove ${memberToRemove.user.firstName} ${memberToRemove.user.lastName} from ${project.name}? Their task assignments, meeting participation, and chat access for this project will be removed. They will remain in the workspace and keep their other project assignments.`}
        confirmLabel="Remove from Project" isDestructive isLoading={removeFromProject.isPending} />}

      <div className="p-6">
        {/* Member Cards Grid */}
      {teamMembers.length === 0 ? (
        <div className="py-10 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-500 mx-auto mb-2.5">
            <Users className="w-5 h-5" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">No team members assigned</h4>
          <p className="text-xs text-slate-500 mt-0.5 max-w-sm mx-auto">
            Team members assigned to this project will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {teamMembers.map((member) => {
            const user = member.user;
            const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Team Member';
            const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'TM';

            return (
              <div
                key={member.id}
                className="p-4 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:shadow-xs transition-all flex items-start gap-3.5 group"
              >
                {/* Avatar */}
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={fullName}
                    className="w-10 h-10 rounded-xl object-cover ring-1 ring-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#070F2B] to-[#1B1A55] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                    {initials}
                  </div>
                )}

                {/* Details */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <h4 className="text-xs font-bold text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                      {fullName}
                    </h4>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0',
                        member.role === 'OWNER'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200/80'
                      )}
                    >
                      {member.role === 'OWNER' ? (
                        <Crown className="w-2.5 h-2.5 text-amber-500" />
                      ) : (
                        <Shield className="w-2.5 h-2.5 text-slate-500" />
                      )}
                      {member.role === 'OWNER' ? 'Owner' : 'Member'}
                    </span>
                  </div>

                  {user.email && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <a
                        href={`mailto:${user.email}`}
                        className="hover:text-blue-600 truncate transition-colors"
                        title={user.email}
                      >
                        {user.email}
                      </a>
                    </div>
                  )}

                  {user.phone && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <a
                        href={`tel:${user.phone}`}
                        className="hover:text-blue-600 truncate transition-colors"
                        title={user.phone}
                      >
                        {user.phone}
                      </a>
                    </div>
                  )}
                  {currentRole === 'OWNER' && member.role === 'MEMBER' && <button type="button"
                    onClick={() => setMemberToRemove(member)} disabled={removeFromProject.isPending}
                    aria-label={`Remove ${fullName} from project`}
                    className="inline-flex items-center gap-1 pt-2 text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50">
                    <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />Remove from Project
                  </button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
};
