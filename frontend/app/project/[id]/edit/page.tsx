'use client';
import { API_URL, authFetch } from '@/lib/api';
import ProjectForm from '../../../../components/ProjectForm';
import AdminOnlyGuard from '../../../../components/AdminOnlyGuard';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function EditProjectPage() {
    const params = useParams();

    return (
        <AdminOnlyGuard>
            <div className="py-8">
                <EditProjectFormWrapper id={params.id as string} />
            </div>
        </AdminOnlyGuard>
    );
}

function EditProjectFormWrapper({ id }: { id: string }) {
    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (id) {
            authFetch(`${API_URL}/projects/${id}`)
                .then(res => (res.ok ? res.json() : null))
                .then(data => {
                    setProject(data);
                    setLoading(false);
                })
                .catch(err => {
                    console.error(err);
                    setLoading(false);
                });
        }
    }, [id]);

    if (loading) return <div>Laster prosjekt...</div>;
    if (!project) return <div>Fant ikke prosjektet.</div>;

    return <ProjectForm initialData={project} isEdit={true} />;
}
