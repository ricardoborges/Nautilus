/**
 * ConnectionManager Component
 * 
 * Replaces the simple dropdown with a searchable modal for managing connections.
 * Allows filtering, quick connection, editing, and deleting.
 */

import React, { useState, useMemo } from 'react';
import {
    Modal,
    Input,
    Select,
    List,
    Button,
    Space,
    Typography,
    Tag,
    Empty,
    Tooltip,
    App,
    Popconfirm
} from 'antd';
import {
    SearchOutlined,
    FilterOutlined,
    PlusOutlined,
    WindowsOutlined,
    LinuxOutlined,
    CodeOutlined,
    EditOutlined,
    DeleteOutlined,
    LoginOutlined,
    LogoutOutlined,
    CheckCircleFilled
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useConnection } from '../../context/ConnectionContext';
import { Connection } from '../../types';
import { WslIcon } from './WslIcon';

const { Text } = Typography;

interface ConnectionManagerProps {
    isOpen: boolean;
    onClose: () => void;
    onEditConnection: (connection: Connection) => void;
    onCreateConnection: () => void;
}

export const ConnectionManager: React.FC<ConnectionManagerProps> = ({
    isOpen,
    onClose,
    onEditConnection,
    onCreateConnection,
}) => {
    const { t } = useTranslation();
    const {
        connections,
        activeConnectionIds,
        openConnection,
        closeConnection,
        refreshConnections
    } = useConnection();
    const { message } = App.useApp();

    const [searchTerm, setSearchTerm] = useState('');
    const [environmentFilter, setEnvironmentFilter] = useState<string[]>([]);

    // Filter connections based on search term and environment
    const filteredConnections = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();

        return connections.filter(conn => {
            // Connections without an environment are treated as "other"
            const env = conn.environment || 'other';
            if (environmentFilter.length > 0 && !environmentFilter.includes(env)) {
                return false;
            }

            if (!term) return true;

            return (
                conn.name.toLowerCase().includes(term) ||
                conn.host.toLowerCase().includes(term) ||
                conn.user?.toLowerCase().includes(term) ||
                conn.environment?.toLowerCase().includes(term) ||
                conn.tags?.some(tag => tag.toLowerCase().includes(term))
            );
        });
    }, [connections, searchTerm, environmentFilter]);

    // Environment options with the amount of connections in each one
    const environmentOptions = useMemo(() => {
        const counts: Record<string, number> = {};
        connections.forEach(conn => {
            const env = conn.environment || 'other';
            counts[env] = (counts[env] || 0) + 1;
        });

        return [
            { emoji: '🔴', value: 'production', labelKey: 'connection.env_production' },
            { emoji: '🟡', value: 'staging', labelKey: 'connection.env_staging' },
            { emoji: '🟢', value: 'development', labelKey: 'connection.env_development' },
            { emoji: '⚪', value: 'other', labelKey: 'connection.env_other' },
        ].map(opt => ({
            value: opt.value,
            label: `${opt.emoji} ${t(opt.labelKey)} (${counts[opt.value] || 0})`,
        }));
    }, [connections, t]);

    const hasFilters = Boolean(searchTerm) || environmentFilter.length > 0;

    const envColorMap: Record<string, string> = {
        production: 'red',
        staging: 'warning',
        development: 'processing',
        other: 'default',
    };

    const envLabelMap: Record<string, string> = {
        production: 'PROD',
        staging: 'STAGING',
        development: 'DEV',
        other: '',
    };

    // Shared renderers used by both grid and list views
    const renderTypeIcon = (item: Connection, size = 18) =>
        item.connectionType === 'rdp'
            ? <WindowsOutlined style={{ fontSize: size, color: '#0078d4' }} />
            : item.connectionType === 'wsl'
                ? <WslIcon size={size} />
                : <LinuxOutlined style={{ fontSize: size, color: '#f57c00' }} />;

    const renderSubtitle = (item: Connection) =>
        item.connectionType === 'wsl'
            ? (item.wslUser && item.wslUser !== 'default' && item.wslUser !== 'root'
                ? `${item.wslUser}@${item.wslDistro || 'default'}`
                : `${item.wslDistro || 'WSL2'} • localhost`)
            : `${item.user}@${item.host}`;

    const renderEnvBadge = (item: Connection) =>
        item.environment && item.environment !== 'other' ? (
            <Tag
                color={envColorMap[item.environment] || 'default'}
                style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 4px', fontWeight: 600, flexShrink: 0 }}
            >
                {envLabelMap[item.environment] || item.environment}
            </Tag>
        ) : null;

    const renderTags = (item: Connection) => (
        <>
            {item.connectionType === 'wsl' && (
                <Tag color="cyan" style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 6px', fontWeight: 600 }}>
                    WSL2
                </Tag>
            )}
            {item.connectionType === 'wsl' && item.wslDistro && (
                <Tag color="blue" style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 6px' }}>
                    {item.wslDistro}
                </Tag>
            )}
            {item.connectionType === 'wsl' && item.containerEngine && item.containerEngine !== 'auto' && (
                <Tag color="purple" style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 6px' }}>
                    {item.containerEngine.toUpperCase()}
                </Tag>
            )}
            {item.tags?.map(tag => (
                <Tag key={tag} style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 4px' }}>
                    #{tag}
                </Tag>
            ))}
        </>
    );

    const renderActionButtons = (item: Connection, isActive: boolean) => (
        <>
            <Tooltip title={isActive ? t('common.disconnect') : t('common.connect')}>
                <Button
                    type="default"
                    danger={isActive}
                    size="small"
                    icon={isActive
                        ? <LogoutOutlined style={{ fontSize: 12 }} />
                        : <LoginOutlined style={{ fontSize: 12 }} />
                    }
                    onClick={(e) => {
                        e.stopPropagation();
                        if (isActive) {
                            closeConnection(item.id);
                        } else {
                            handleConnect(item);
                        }
                    }}
                    style={{ height: 24, padding: '0 8px', fontSize: 12 }}
                >
                    {isActive ? t('common.disconnect') : t('common.connect')}
                </Button>
            </Tooltip>
            <Tooltip title={t('common.edit')}>
                <Button
                    size="small"
                    icon={<EditOutlined style={{ fontSize: 12 }} />}
                    onClick={(e) => {
                        e.stopPropagation();
                        onClose();
                        onEditConnection(item);
                    }}
                    style={{ height: 24, width: 24 }}
                />
            </Tooltip>
            <Popconfirm
                title={t('common.delete_connection')}
                description={t('common.confirm_delete_connection', { name: item.name })}
                onConfirm={(e) => {
                    e?.stopPropagation();
                    handleDelete(item.id);
                }}
                onCancel={(e) => e?.stopPropagation()}
                okText={t('common.delete')}
                cancelText={t('common.cancel')}
                okButtonProps={{ danger: true }}
            >
                <Tooltip title={t('common.delete')}>
                    <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                        onClick={(e) => e.stopPropagation()}
                        style={{ height: 24, width: 24 }}
                    />
                </Tooltip>
            </Popconfirm>
        </>
    );

    const handleConnect = async (conn: Connection) => {
        if (conn.connectionType === 'rdp') {
            try {
                let password: string | null = null;
                if (conn.rdpAuthMethod === 'credentials') {
                    password = await window.ssm.getPassword(conn.id);
                }
                await window.ssm.rdpConnect({
                    connectionId: conn.id,
                    host: conn.host,
                    port: conn.port || 3389,
                    username: conn.user,
                    password: password || undefined,
                    domain: conn.domain,
                    useWindowsAuth: conn.rdpAuthMethod === 'windows_auth',
                });
                message.success(t('rdp.session_launched', { name: conn.name }));
                onClose();
            } catch (err) {
                message.error(t('rdp.launch_failed', { error: (err as Error).message }));
            }
        } else {
            // SSH
            openConnection(conn.id);
            onClose();
        }
    };

    const handleDelete = async (connId: string) => {
        await window.ssm.removeConnection(connId);
        refreshConnections();
        message.success(t('common.connection_deleted'));
    };

    return (
        <Modal
            title={t('common.connections')}
            open={isOpen}
            onCancel={onClose}
            footer={[
                <Button key="new" type="primary" icon={<PlusOutlined />} onClick={() => {
                    onClose();
                    onCreateConnection();
                }}>
                    {t('common.new_connection')}
                </Button>,
                <Button key="close" onClick={onClose}>
                    {t('common.close')}
                </Button>
            ]}
            width="90%"
            style={{ maxWidth: 1000, paddingBottom: 0 }}
            styles={{ body: { height: '60vh', overflowY: 'auto', overflowX: 'hidden', paddingRight: 8 } }}
        >
            <Space.Compact style={{ display: 'flex', marginBottom: 16 }}>
                <Input
                    placeholder={t('common.search_connections')}
                    prefix={<SearchOutlined />}
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    style={{ flex: 1 }}
                    autoFocus
                    allowClear
                    size="large"
                />
                <Select
                    mode="multiple"
                    placeholder={<Space size={4}><FilterOutlined />{t('connection.environment')}</Space>}
                    value={environmentFilter}
                    onChange={setEnvironmentFilter}
                    options={environmentOptions}
                    style={{ minWidth: 220, maxWidth: 360 }}
                    size="large"
                    allowClear
                    maxTagCount="responsive"
                />
            </Space.Compact>

            {filteredConnections.length === 0 ? (
                <Empty
                    description={
                        hasFilters
                            ? t('common.no_results')
                            : t('common.no_connections_yet')
                    }
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                />
            ) : (
                <List
                    dataSource={filteredConnections}
                    renderItem={item => {
                        const isActive = activeConnectionIds.includes(item.id);
                        return (
                            <List.Item
                                style={{
                                    padding: '6px 8px',
                                    cursor: 'pointer',
                                    borderRadius: 6,
                                    transition: 'all 0.3s',
                                    background: isActive ? 'rgba(22, 119, 255, 0.05)' : 'transparent',
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.background = isActive ? 'rgba(22, 119, 255, 0.08)' : 'var(--ant-color-bg-elevated, rgba(255,255,255,0.04))';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.background = isActive ? 'rgba(22, 119, 255, 0.05)' : 'transparent';
                                }}
                                onDoubleClick={() => handleConnect(item)}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
                                    {renderTypeIcon(item)}
                                    <div style={{ width: 240, flexShrink: 0, overflow: 'hidden' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                            {renderEnvBadge(item)}
                                            <Text strong style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {item.name}
                                            </Text>
                                            {isActive && (
                                                <Tag color="success" icon={<CheckCircleFilled />} style={{ margin: 0, fontSize: 10, lineHeight: '16px', flexShrink: 0 }}>
                                                    {t('common.active')}
                                                </Tag>
                                            )}
                                        </div>
                                        <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                                            {renderSubtitle(item)}
                                        </Text>
                                    </div>
                                    {item.description ? (
                                        <Typography.Paragraph
                                            type="secondary"
                                            style={{ flex: 1, marginBottom: 0, fontSize: 11, minWidth: 0 }}
                                            ellipsis={{ rows: 1, tooltip: true }}
                                        >
                                            {item.description}
                                        </Typography.Paragraph>
                                    ) : (
                                        <div style={{ flex: 1 }} />
                                    )}
                                    <div style={{ display: 'flex', flexWrap: 'nowrap', gap: 4, flexShrink: 1, minWidth: 0, overflow: 'hidden' }}>
                                        {renderTags(item)}
                                    </div>
                                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                        {renderActionButtons(item, isActive)}
                                    </div>
                                </div>
                            </List.Item>
                        );
                    }}
                />
            )}
        </Modal>
    );
};
