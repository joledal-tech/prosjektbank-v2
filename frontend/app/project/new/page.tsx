'use client';

import ProjectForm from '../../../components/ProjectForm';
import AdminOnlyGuard from '../../../components/AdminOnlyGuard';

export default function NewProjectPage() {
    return (
        <AdminOnlyGuard>
            <div className="py-8">
                <ProjectForm />
            </div>
        </AdminOnlyGuard>
    );
}
