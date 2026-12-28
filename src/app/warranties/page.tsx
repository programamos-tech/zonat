'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { WarrantyTable } from '@/components/warranties/warranty-table'
import { WarrantyModal } from '@/components/warranties/warranty-modal'
import { useAuth } from '@/contexts/auth-context'
import { WarrantyService } from '@/lib/warranty-service'
import type { Warranty } from '@/types'

export default function WarrantiesPage() {
  const { user } = useAuth()
  const [warranties, setWarranties] = useState<Warranty[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const lastLoad = useRef(0)

  const loadWarranties = useCallback(async () => {
    // Si hay varias cargas a la vez, solo cuenta la última
    const request = ++lastLoad.current
    setIsLoading(true)
    try {
      const list = await WarrantyService.getWarrantyList()
      if (request !== lastLoad.current) return
      setWarranties(list)
      setLoadFailed(false)
    } catch (error) {
      if (request !== lastLoad.current) return
      console.error('[Garantías] No cargaron:', error)
      setWarranties([])
      setLoadFailed(true)
    } finally {
      if (request === lastLoad.current) setIsLoading(false)
    }
  }, [])

  // Una sola carga cuando se conoce el usuario, y otra si cambia de tienda
  const userId = user?.id
  const storeId = user?.storeId
  useEffect(() => {
    if (!userId) return
    setWarranties([])
    loadWarranties()
  }, [userId, storeId, loadWarranties])

  const handleSave = async (warranty: Omit<Warranty, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      await WarrantyService.createWarranty({ ...warranty, createdBy: userId })
      toast.success('Garantía registrada')
    } finally {
      // Si falla, la ventana queda abierta con el aviso y la lista muestra si alcanzó a guardarse
      loadWarranties()
    }
  }

  return (
    <div className="space-y-4 bg-white py-4 dark:bg-neutral-950 max-xl:pb-1 md:space-y-6 md:py-6">
      <WarrantyTable
        warranties={warranties}
        isLoading={isLoading}
        loadFailed={loadFailed}
        onCreate={() => setShowCreateModal(true)}
        onRefresh={loadWarranties}
      />

      {showCreateModal && (
        <WarrantyModal isOpen onClose={() => setShowCreateModal(false)} onSave={handleSave} />
      )}
    </div>
  )
}
