'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmationModal } from '@/components/ui/confirmation-modal'
import { UserModal, type UserForm } from '@/components/roles/user-modal'
import { UserTable } from '@/components/roles/user-table'
import { useAuth } from '@/contexts/auth-context'
import { AuthService } from '@/lib/auth-service'
import { MAIN_STORE_ID } from '@/lib/report-service'
import { canAccessAllStores } from '@/lib/store-helper'
import { StoresService } from '@/lib/stores-service'
import type { Store, User } from '@/types'

export function UserManagement() {
  const { user: currentUser, createUser, updateUser, deleteUser } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [stores, setStores] = useState<Store[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  /** null = cerrada, 'new' = usuario nuevo */
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<User | null>(null)
  const [deleting, setDeleting] = useState(false)
  const canManageStores = canAccessAllStores(currentUser)

  const load = useCallback(async () => {
    setLoading(true)
    const [userList, storeList] = await Promise.all([
      AuthService.getAllUsers(),
      canManageStores ? StoresService.getAllStores(true) : [],
    ])
    // Siempre existe al menos quien está mirando: una lista vacía es que no cargó
    setFailed(userList.length === 0)
    setUsers(userList)
    setStores(storeList)
    setLoading(false)
  }, [canManageStores])

  useEffect(() => {
    load()
  }, [load])

  const save = async (form: UserForm) => {
    const isNew = editing === 'new'
    const saved =
      editing === null
        ? false
        : isNew
          ? await createUser({ ...form, storeId: form.storeId || undefined })
          : await updateUser((editing as User).id, form)
    if (!saved) {
      toast.error(isNew ? 'No se pudo crear. Revisa que el correo no esté en uso.' : 'No se pudieron guardar los cambios')
      return false
    }
    toast.success(isNew ? 'Usuario creado' : 'Cambios guardados')
    setEditing(null)
    load()
    return true
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    const deleted = await deleteUser(toDelete.id)
    setDeleting(false)
    if (!deleted) {
      toast.error('No se pudo eliminar el usuario')
      return
    }
    toast.success('Usuario eliminado')
    setToDelete(null)
    load()
  }

  const closeModal = useCallback(() => setEditing(null), [])
  const storeName = (user: User) => stores.find((s) => s.id === (user.storeId || MAIN_STORE_ID))?.name ?? '—'

  return (
    <>
      <UserTable
        users={users}
        loading={loading}
        failed={failed}
        currentUserId={currentUser?.id}
        storeName={stores.length > 0 ? storeName : undefined}
        onCreate={() => setEditing('new')}
        onRefresh={load}
        onEdit={setEditing}
        onDelete={setToDelete}
      />

      {editing && (
        <UserModal
          user={editing === 'new' ? null : editing}
          isSelf={editing !== 'new' && editing.id === currentUser?.id}
          stores={stores}
          onClose={closeModal}
          onSave={save}
        />
      )}

      <ConfirmationModal
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        title="Eliminar usuario"
        description={`¿Seguro que quieres eliminar a ${toDelete?.name}? No se puede deshacer. Si solo quieres que no entre, edítalo y desactívalo.`}
        confirmText="Eliminar usuario"
        cancelText="Cancelar"
        variant="destructive"
        isLoading={deleting}
      />
    </>
  )
}
