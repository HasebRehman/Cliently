import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Project, ProjectTeamMember } from '../../types/project.js';
import { Users, Mail, Phone, Shield, Crown, ChevronDown, Check } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { OrgMember } from '../../types/member.js';
import { Modal } from '../ui/Modal.js';
import { Button } from '../ui/Button.js';
import { useToast } from '../../contexts/ToastContext.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';

export interface ProjectTeamSectionProps {
  project: Project;
}

export const ProjectTeamSection: React.FC<ProjectTeamSectionProps> = ({ project }) => {
  const { user, currentRole, activeOrgId } = useAuth();

  const queryClient = useQueryClient();
  const { success } = useToast();
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);
  const memberDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isMemberDropdownOpen) return;
    const closeOutside = (event: MouseEvent) => {
      if (!memberDropdownRef.current?.contains(event.target as Node)) setIsMemberDropdownOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [isMemberDropdownOpen]);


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
      <div className="px-6 py-4 bg-[#070F2B] text-white border-b border-[#1B1A55] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1B1A55] border border-[#535C91]/40 flex items-center justify-center text-blue-400 shrink-0 shadow-2xs">
            <Users className="w-5 h-5 text-[#9290C3]" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-bold text-white font-heading">
                Assigned Team Members
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1B1A55] text-blue-200 border border-[#535C91]/50">
                {teamMembers.length} {teamMembers.length === 1 ? 'Member' : 'Members'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Team members allocated to work on and deliver this project.
            </p>
          </div>
        </div>
        {currentRole === 'OWNER' && (
          <Button onClick={() => { assignMember.reset(); setSelectedMemberId(''); setIsMemberDropdownOpen(false); setIsAssignOpen(true); }}>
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
            <div ref={memberDropdownRef} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsMemberDropdownOpen(false); }} onKeyDown={(event) => { if (event.key === 'Escape' && isMemberDropdownOpen) { event.stopPropagation(); setIsMemberDropdownOpen(false); } }}>
              <label id="project-team-member-label" htmlFor="project-team-member" className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading mb-1.5">Team member</label>
              <div className="relative">
                <button id="project-team-member" type="button" aria-labelledby="project-team-member-label" aria-haspopup="listbox" aria-expanded={isMemberDropdownOpen} disabled={assignMember.isPending} onClick={() => setIsMemberDropdownOpen(!isMemberDropdownOpen)} className={cn('w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white border rounded-xl text-sm font-medium transition-all text-left cursor-pointer focus:outline-none focus:ring-4 focus:ring-[#535C91]/15 disabled:opacity-50', isMemberDropdownOpen ? 'border-[#535C91] ring-4 ring-[#535C91]/15' : 'border-slate-300 hover:border-slate-400')}>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0"><Users className="w-3.5 h-3.5 text-blue-600" /></span>
                    <span className={cn('truncate', !selectedMemberId && 'text-slate-400 font-normal')}>
                      {selectedMemberId ? (() => { const member = availableMembers.find((item) => item.id === selectedMemberId); return member ? `${member.user.firstName} ${member.user.lastName} (${member.user.email})` : 'Select a team member'; })() : 'Select a team member'}
                    </span>
                  </span>
                  <ChevronDown className={cn('w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200', isMemberDropdownOpen && 'rotate-180 text-[#535C91]')} />
                </button>
                {isMemberDropdownOpen && (
                  <div role="listbox" aria-labelledby="project-team-member-label" className="absolute z-50 top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 max-h-56 overflow-y-auto">
                    {availableMembers.map((member) => (
                      <button key={member.id} type="button" role="option" aria-selected={selectedMemberId === member.id} onClick={() => { setSelectedMemberId(member.id); setIsMemberDropdownOpen(false); document.getElementById('project-team-member')?.focus(); }} className={cn('w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer my-0.5', selectedMemberId === member.id ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900')}>
                        <span className="min-w-0"><span className="block truncate font-semibold">{member.user.firstName} {member.user.lastName}</span><span className="block truncate text-slate-500 mt-0.5">{member.user.email}</span></span>
                        {selectedMemberId === member.id && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {assignMember.isError && <p role="alert" className="text-sm text-rose-600">{getFriendlyErrorMessage(assignMember.error)}</p>}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" disabled={assignMember.isPending} onClick={() => setIsAssignOpen(false)}>Cancel</Button>
            <Button disabled={!selectedMemberId || isMembersError || isLoadingMembers} isLoading={assignMember.isPending} onClick={() => assignMember.mutate()}>Assign to Project</Button>
          </div>
        </div>
      </Modal>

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
