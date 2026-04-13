import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'

interface LogEntry {
  id: string
  timestamp: string
  level: string
  source: string
  message: string
}

interface UploadSession {
  id: string
  filename: string
  uploadTime: string
  entryCount: number
}

const LEVEL_COLORS: Record<string, string> = {
  DEBUG: 'bg-gray-100 text-gray-800',
  INFO: 'bg-blue-100 text-blue-800',
  WARNING: 'bg-yellow-100 text-yellow-800',
  ERROR: 'bg-red-100 text-red-800',
  CRITICAL: 'bg-purple-100 text-purple-800',
  FATAL: 'bg-red-900 text-white',
  TRACE: 'bg-gray-200 text-gray-800',
}

const CHART_COLORS: Record<string, string> = {
  DEBUG: '#9CA3AF',
  INFO: '#3B82F6',
  WARNING: '#F59E0B',
  ERROR: '#EF4444',
  CRITICAL: '#8B5CF6',
  FATAL: '#7F1D1D',
  TRACE: '#D1D5DB',
}

// Helper to get color for unknown levels
const getLevelColor = (level: string): string => {
  return LEVEL_COLORS[level] || 'bg-gray-100 text-gray-800'
}

const getChartColor = (level: string): string => {
  return CHART_COLORS[level] || '#6B7280'
}

function LogViewer() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [selectedLevels, setSelectedLevels] = useState<string[]>([])
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [searchText, setSearchText] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isAnalyticsExpanded, setIsAnalyticsExpanded] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(true)
  const [sessions, setSessions] = useState<UploadSession[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [totalLogs, setTotalLogs] = useState(0)
  const [uniqueLevels, setUniqueLevels] = useState<string[]>([])
  const [analytics, setAnalytics] = useState<any>(null)
  const [isLevelDropdownOpen, setIsLevelDropdownOpen] = useState(false)
  const itemsPerPage = 10

  // Fetch sessions on mount and set selected session from URL
  useEffect(() => {
    fetchSessions()
    const sessionParam = searchParams.get('session')
    if (sessionParam) {
      setSelectedSessionId(Number(sessionParam))
    }
  }, [])

  // Fetch logs, levels, and analytics when session changes
  useEffect(() => {
    if (selectedSessionId) {
      fetchLogs()
      fetchLevels()
      fetchAnalytics()
    }
  }, [selectedSessionId])

  // Fetch logs when filters change (not session)
  useEffect(() => {
    if (selectedSessionId) {
      fetchLogs()
    }
  }, [currentPage, selectedLevels, startTime, endTime, searchText])

  const fetchSessions = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/sessions`)
      if (response.ok) {
        const data = await response.json()
        setSessions(data.map((s: any) => ({
          id: String(s.id),
          filename: s.filename,
          uploadTime: s.upload_time,
          entryCount: s.total_entries
        })))
        if (data.length > 0 && !selectedSessionId) {
          setSelectedSessionId(data[0].id)
        }
      }
    } catch (error) {
      console.error('Failed to fetch sessions:', error)
    }
  }

  const fetchLogs = async () => {
    if (!selectedSessionId) return

    try {
      const params = new URLSearchParams({
        page: String(currentPage),
        page_size: String(itemsPerPage),
      })
      
      if (selectedLevels.length > 0) {
        selectedLevels.forEach(level => params.append('levels', level))
      }
      if (startTime) params.append('start_time', startTime)
      if (endTime) params.append('end_time', endTime)
      if (searchText) params.append('search', searchText)

      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/sessions/${selectedSessionId}/logs?${params}`)
      if (response.ok) {
        const data = await response.json()
        setLogs(data.logs.map((log: any) => ({
          id: String(log.id),
          timestamp: log.timestamp || '',
          level: log.level,
          source: log.source,
          message: log.message
        })))
        setTotalLogs(data.total)
      }
    } catch (error) {
      console.error('Failed to fetch logs:', error)
    }
  }

  const fetchLevels = async () => {
    if (!selectedSessionId) return

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/sessions/${selectedSessionId}/levels`)
      if (response.ok) {
        const data = await response.json()
        setUniqueLevels(data.levels)
      }
    } catch (error) {
      console.error('Failed to fetch levels:', error)
    }
  }

  const fetchAnalytics = async () => {
    if (!selectedSessionId) return

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/sessions/${selectedSessionId}/analytics`)
      if (response.ok) {
        const data = await response.json()
        setAnalytics(data)
      }
    } catch (error) {
      console.error('Failed to fetch analytics:', error)
    }
  }

  const handleLevelToggle = (level: string) => {
    setSelectedLevels((prev) =>
      prev.includes(level)
        ? prev.filter((l) => l !== level)
        : [...prev, level]
    )
  }

  const handleReset = () => {
    setSelectedLevels([])
    setStartTime('')
    setEndTime('')
    setSearchText('')
    setCurrentPage(1)
  }

  const handleSessionClick = (sessionId: number) => {
    setSelectedSessionId(sessionId)
    setCurrentPage(1)
  }

  // Analytics calculations from backend (entire session)
  const levelCounts = analytics?.level_counts || {}
  const totalEntries = Object.values(levelCounts).reduce((sum: number, count) => sum + (count as number), 0)
  const errorCount = (levelCounts['ERROR'] as number) || 0
  const warnCount = (levelCounts['WARNING'] as number) || 0
  const topErrorMessage = analytics?.top_errors?.[0]?.message || 'N/A'

  // Log level distribution for bar chart
  const levelDistribution = uniqueLevels.map((level) => ({
    level,
    count: levelCounts[level] || 0,
  }))

  // Entries per 30 seconds for line chart
  const intervalData = Object.entries(analytics?.entries_per_interval || {})
    .map(([interval, count]) => ({ interval, count: count as number }))
    .sort((a, b) => a.interval.localeCompare(b.interval))

  const totalPages = Math.ceil(totalLogs / itemsPerPage)
  const paginatedLogs = logs

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* History Sidebar */}
      <aside
        className={`fixed left-0 top-0 h-full bg-white shadow-lg z-20 transition-transform duration-300 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } w-64 lg:relative lg:translate-x-0`}
      >
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800">Upload History</h2>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden text-gray-500 hover:text-gray-700"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="p-4 overflow-y-auto h-[calc(100vh-60px)]">
          {sessions.map((session) => (
            <div
              key={session.id}
              onClick={() => handleSessionClick(Number(session.id))}
              className={`mb-3 p-3 rounded-lg cursor-pointer transition-colors ${
                selectedSessionId === Number(session.id)
                  ? 'bg-blue-100 border-2 border-blue-500'
                  : 'bg-gray-50 hover:bg-gray-100'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{session.filename}</p>
                  <p className="text-xs text-gray-500 mt-1">{session.uploadTime}</p>
                  <p className="text-xs text-gray-600 mt-1">{session.entryCount} entries</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Mobile sidebar overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-10 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="bg-white shadow-sm p-4 flex items-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-800"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            <span className="font-medium">Back</span>
          </button>
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="lg:hidden text-gray-600 hover:text-gray-800"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <h1 className="text-2xl font-bold text-gray-800">Log Viewer</h1>
        </header>

        <div className="flex-1 p-6 overflow-auto">
          <div className="max-w-7xl mx-auto">

        {/* Filter Bar */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex flex-wrap gap-4 items-end">
            {/* Log Level Multi-select */}
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Log Level
              </label>
              <div className="relative">
                <button
                  className="w-full px-4 py-2 border border-gray-300 rounded-md bg-white text-left focus:outline-none focus:ring-2 focus:ring-blue-500 flex items-center justify-between"
                  onClick={() => setIsLevelDropdownOpen(!isLevelDropdownOpen)}
                >
                  {selectedLevels.length > 0
                    ? `${selectedLevels.length} selected`
                    : 'Select levels'}
                  <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {isLevelDropdownOpen && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
                    {uniqueLevels.map((level) => (
                      <label
                        key={level}
                        className="flex items-center px-4 py-2 hover:bg-gray-100 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedLevels.includes(level)}
                          onChange={() => handleLevelToggle(level)}
                          className="mr-2"
                        />
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getLevelColor(level)}`}>
                          {level}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Start Time */}
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Time
              </label>
              <input
                type="datetime-local"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* End Time */}
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Time
              </label>
              <input
                type="datetime-local"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Search Box */}
            <div className="flex-1 min-w-[200px]">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Search
              </label>
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search messages..."
                className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Reset Button */}
            <button
              onClick={handleReset}
              className="px-6 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 transition-colors"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Log Table */}
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Timestamp
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Level
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Source
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Message
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {paginatedLogs.length > 0 ? (
                paginatedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {log.timestamp}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 rounded text-xs font-medium ${getLevelColor(log.level)}`}>
                        {log.level}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {log.source}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {log.message}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">
                    No logs found
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Pagination */}
          {totalLogs > 0 && (
            <div className="bg-gray-50 px-6 py-3 flex items-center justify-between border-t border-gray-200">
              <div className="text-sm text-gray-700">
                Showing {(currentPage - 1) * itemsPerPage + 1} to{' '}
                {Math.min(currentPage * itemsPerPage, totalLogs)} of{' '}
                {totalLogs} results
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="px-3 py-1 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                  <button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    className={`px-3 py-1 border rounded-md text-sm font-medium ${
                      currentPage === page
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {page}
                  </button>
                ))}
                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Analytics Panel */}
        <div className="bg-white rounded-lg shadow-md overflow-hidden mt-6">
          <button
            onClick={() => setIsAnalyticsExpanded(!isAnalyticsExpanded)}
            className="w-full px-6 py-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
          >
            <h2 className="text-lg font-semibold text-gray-800">Analytics</h2>
            <svg
              className={`w-5 h-5 text-gray-600 transition-transform ${
                isAnalyticsExpanded ? 'rotate-180' : ''
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {isAnalyticsExpanded && (
            <div className="p-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div className="bg-blue-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-1">Total Entries</p>
                  <p className="text-2xl font-bold text-blue-600">{totalEntries}</p>
                </div>
                <div className="bg-red-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-1">Error Count</p>
                  <p className="text-2xl font-bold text-red-600">{errorCount}</p>
                </div>
                <div className="bg-yellow-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-1">Warning Count</p>
                  <p className="text-2xl font-bold text-yellow-600">{warnCount}</p>
                </div>
                <div className="bg-purple-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600 mb-1">Top Error</p>
                  <p className="text-sm font-medium text-purple-600 truncate">{topErrorMessage}</p>
                </div>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bar Chart - Log Level Distribution */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-gray-700 mb-4">Log Level Distribution</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={levelDistribution}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="level" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" fill="#3B82F6">
                        {levelDistribution.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={getChartColor(entry.level)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Line Chart - Entries per 30 Seconds */}
                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="text-sm font-medium text-gray-700 mb-4">Entries per 30 Seconds</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={intervalData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="interval" />
                      <YAxis />
                      <Tooltip />
                      <Line type="monotone" dataKey="count" stroke="#3B82F6" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default LogViewer
