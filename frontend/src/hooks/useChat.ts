import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { keys } from '../lib/cache'
import type { Conversation, MessagePage } from '../lib/types'

export const useConversations = () =>
  useQuery({
    queryKey: keys.conversations,
    queryFn: () => api.get<Conversation[]>('/conversations'),
  })

export const useMessages = (conversationId: number) =>
  useInfiniteQuery({
    queryKey: keys.messages(conversationId),
    queryFn: ({ pageParam }) =>
      api.get<MessagePage>(`/conversations/${conversationId}/messages${pageParam ? `?before=${pageParam}` : ''}`),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next_before,
  })
