/**
 * ConnectionModal Component
 * 
 * Modal for creating and editing SSH/RDP connections.
 * Uses Ant Design Modal and Form components.
 */

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Modal,
    Form,
    Input,
    Radio,
    Checkbox,
    Button,
    Space,
    Alert,
    message,
    Divider,
    InputNumber,
    Select,
} from 'antd';
import {
    KeyOutlined,
    LockOutlined,
    ExperimentOutlined,
    CheckCircleOutlined,
    LoadingOutlined,
    WindowsOutlined,
    LinuxOutlined,
    CodeOutlined,
    DesktopOutlined,
    BranchesOutlined,
    ContainerOutlined,
} from '@ant-design/icons';
import { useConnection } from '../../context/ConnectionContext';
import { WslIcon } from '../connections/WslIcon';
import type { Connection, ConnectionFormData } from '../../types';

interface ConnectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: () => void;
    connection?: Connection | null;
}

export const ConnectionModal: React.FC<ConnectionModalProps> = ({
    isOpen,
    onClose,
    onSave,
    connection
}) => {
    const { t } = useTranslation();
    const { connections } = useConnection();
    const [form] = Form.useForm();
    const isEditing = !!connection;

    const availableBastions = connections.filter(
        (c) => c.connectionType === 'ssh' && (!connection || c.id !== connection.id)
    );

    const [password, setPassword] = useState('');
    const [isTesting, setIsTesting] = useState(false);
    const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isWslAvailable, setIsWslAvailable] = useState(false);
    const [wslDistros, setWslDistros] = useState<string[]>([]);

    useEffect(() => {
        window.ssm.wslIsAvailable().then(res => {
            setIsWslAvailable(res.available);
            if (res.available) {
                window.ssm.wslListDistros().then(distroRes => {
                    setWslDistros(distroRes.distros || []);
                });
            }
        }).catch(() => {
            setIsWslAvailable(false);
        });
    }, []);

    // Watch form values
    const connectionType = Form.useWatch('connectionType', form);
    const authMethod = Form.useWatch('authMethod', form);
    const rdpAuthMethod = Form.useWatch('rdpAuthMethod', form);

    // Reset form when modal opens
    useEffect(() => {
        if (isOpen) {
            if (connection) {
                form.setFieldsValue({
                    name: connection.name,
                    description: connection.description,
                    host: connection.host,
                    user: connection.user,
                    connectionType: connection.connectionType || 'ssh',
                    wslDistro: connection.wslDistro,
                    wslUser: connection.wslUser,
                    authMethod: connection.authMethod,
                    keyPath: connection.keyPath || '',
                    autoConnect: connection.autoConnect || false,
                    rdpAuthMethod: connection.rdpAuthMethod || 'credentials',
                    domain: connection.domain || '',
                    port: connection.port,
                    environment: connection.environment || 'other',
                    tags: connection.tags || [],
                    bastionConnectionId: connection.bastionConnectionId || undefined,
                    containerEngine: connection.containerEngine || 'auto',
                });
                // Load password if editing
                window.ssm.getPassword(connection.id).then(pwd => {
                    if (pwd) setPassword(pwd);
                });
            } else {
                form.setFieldsValue({
                    name: '',
                    description: '',
                    host: '',
                    user: 'root',
                    connectionType: 'ssh',
                    wslDistro: undefined,
                    wslUser: '',
                    authMethod: 'password',
                    keyPath: '',
                    autoConnect: false,
                    rdpAuthMethod: 'credentials',
                    domain: '',
                    port: undefined,
                    environment: 'other',
                    tags: [],
                    bastionConnectionId: undefined,
                    containerEngine: 'auto',
                });
                setPassword('');
            }
            setTestResult(null);
            setError(null);
        }
    }, [isOpen, connection, form]);

    // Update default user when connection type changes
    useEffect(() => {
        if (!isEditing && connectionType) {
            const currentUser = form.getFieldValue('user');
            if (connectionType === 'ssh' && (!currentUser || currentUser === 'Administrator')) {
                form.setFieldValue('user', 'root');
            } else if (connectionType === 'rdp' && (!currentUser || currentUser === 'root')) {
                form.setFieldValue('user', 'Administrator');
            }
        }
    }, [connectionType, isEditing, form]);

    const handleTest = async () => {
        if (connectionType === 'rdp') {
            message.info(t('connection.rdp_test_not_available'));
            return;
        }

        if (connectionType === 'wsl') {
            try {
                await form.validateFields(['wslDistro']);
            } catch {
                return;
            }
        } else {
            try {
                await form.validateFields(['host', 'user']);
            } catch {
                return;
            }
        }

        setIsTesting(true);
        setTestResult(null);
        setError(null);

        try {
            const values = form.getFieldsValue();
            const isWsl = values.connectionType === 'wsl';
            const formData: ConnectionFormData = {
                name: values.name,
                description: values.description,
                host: isWsl ? 'localhost' : values.host,
                user: isWsl ? (values.wslUser || 'default') : values.user,
                connectionType: values.connectionType || 'ssh',
                authMethod: values.connectionType === 'rdp' ? 'password' : (isWsl ? 'password' : values.authMethod),
                keyPath: values.connectionType === 'ssh' && values.authMethod === 'key' ? values.keyPath : '',
                autoConnect: values.autoConnect || false,
                bastionConnectionId: values.connectionType === 'ssh' ? (values.bastionConnectionId || undefined) : undefined,
                wslDistro: isWsl ? values.wslDistro : undefined,
                wslUser: isWsl ? values.wslUser : undefined,
            };

            await window.ssm.testConnection({ ...formData, password });
            setTestResult('success');
            message.success(t('connection.test_success'));
        } catch (err) {
            setTestResult('error');
            setError((err as Error).message);
        } finally {
            setIsTesting(false);
        }
    };

    const handleSave = async () => {
        try {
            const values = await form.validateFields();
            const isWsl = values.connectionType === 'wsl';

            const formData: ConnectionFormData = {
                name: values.name,
                description: values.description,
                host: isWsl ? 'localhost' : values.host,
                user: isWsl ? (values.wslUser || 'default') : values.user,
                connectionType: values.connectionType || 'ssh',
                authMethod: values.connectionType === 'rdp' ? 'password' : (isWsl ? 'password' : values.authMethod),
                keyPath: values.connectionType === 'ssh' && values.authMethod === 'key' ? values.keyPath : '',
                autoConnect: values.autoConnect || false,
                rdpAuthMethod: values.connectionType === 'rdp' ? values.rdpAuthMethod : undefined,
                domain: values.connectionType === 'rdp' ? values.domain : undefined,
                port: isWsl ? undefined : values.port,
                environment: values.environment || 'other',
                tags: values.tags || [],
                bastionConnectionId: values.connectionType === 'ssh' ? (values.bastionConnectionId || null) : null,
                wslDistro: isWsl ? values.wslDistro : undefined,
                wslUser: isWsl ? values.wslUser : undefined,
                containerEngine: values.containerEngine || 'auto',
            };

            // Validate password for SSH connections with password auth
            if (values.connectionType === 'ssh' && formData.authMethod === 'password' && !password && !isEditing) {
                setError(t('connection.password_required'));
                return;
            }

            // Validate password for RDP connections with credentials auth
            if (values.connectionType === 'rdp' && values.rdpAuthMethod === 'credentials' && !password && !isEditing) {
                setError(t('connection.password_required'));
                return;
            }

            setIsSaving(true);
            setError(null);

            if (isEditing && connection) {
                await window.ssm.updateConnection(connection.id, formData);
                // Save password for SSH password auth or RDP credentials auth
                const shouldSavePassword =
                    (formData.connectionType === 'ssh' && formData.authMethod === 'password') ||
                    (formData.connectionType === 'rdp' && formData.rdpAuthMethod === 'credentials');
                if (shouldSavePassword && password) {
                    await window.ssm.setPassword(connection.id, password);
                }
                message.success(t('connection.connection_updated'));
            } else {
                const newConn = await window.ssm.addConnection(formData);
                // Save password for SSH password auth or RDP credentials auth
                const shouldSavePassword =
                    (formData.connectionType === 'ssh' && formData.authMethod === 'password') ||
                    (formData.connectionType === 'rdp' && formData.rdpAuthMethod === 'credentials');
                if (shouldSavePassword && password) {
                    await window.ssm.setPassword(newConn.id, password);
                }
                message.success(t('connection.connection_created'));
            }
            onSave();
            onClose();
        } catch (err) {
            if (err && typeof err === 'object' && 'errorFields' in err) {
                // Form validation error - already shown by Ant Design
                return;
            }
            setError((err as Error).message);
        } finally {
            setIsSaving(false);
        }
    };

    // Determine if we should show test button
    const showTestButton = connectionType === 'ssh' || connectionType === 'wsl';

    return (
        <Modal
            title={isEditing ? t('common.edit_connection') : t('common.new_connection')}
            open={isOpen}
            onCancel={onClose}
            width={560}
            footer={[
                showTestButton && (
                    <Button
                        key="test"
                        icon={isTesting ? <LoadingOutlined /> : <ExperimentOutlined />}
                        onClick={handleTest}
                        loading={isTesting}
                    >
                        {t('common.test')}
                    </Button>
                ),
                <Button key="cancel" onClick={onClose}>
                    {t('common.cancel')}
                </Button>,
                <Button
                    key="save"
                    type="primary"
                    onClick={handleSave}
                    loading={isSaving}
                >
                    {isEditing ? t('common.save') : t('common.create')}
                </Button>,
            ].filter(Boolean)}
        >
            <Form
                form={form}
                layout="vertical"
                initialValues={{
                    connectionType: 'ssh',
                    authMethod: 'password',
                    user: 'root',
                    autoConnect: false,
                    rdpAuthMethod: 'credentials',
                }}
            >
                {/* Connection Type */}
                <Form.Item
                    name="connectionType"
                    label={t('connection.connection_type')}
                >
                    <Radio.Group buttonStyle="solid" optionType="button">
                        <Radio.Button value="ssh">
                            <Space>
                                <LinuxOutlined />
                                SSH (Linux)
                            </Space>
                        </Radio.Button>
                        <Radio.Button value="rdp">
                            <Space>
                                <WindowsOutlined />
                                RDP (Windows)
                            </Space>
                        </Radio.Button>
                        {isWslAvailable && (
                            <Radio.Button value="wsl">
                                <Space>
                                    <WslIcon size={14} />
                                    WSL2 (Linux)
                                </Space>
                            </Radio.Button>
                        )}
                    </Radio.Group>
                </Form.Item>

                <Divider style={{ margin: '16px 0' }} />

                {/* Name */}
                <Form.Item
                    name="name"
                    label={t('connection.name')}
                    rules={[{ required: true, message: t('connection.name_required') }]}
                >
                    <Input placeholder={t('connection.name_placeholder')} />
                </Form.Item>

                {/* Description */}
                <Form.Item
                    name="description"
                    label={t('connection.description')}
                >
                    <Input.TextArea placeholder={t('connection.description_placeholder')} rows={2} />
                </Form.Item>

                {/* WSL specific fields */}
                {connectionType === 'wsl' && (
                    <>
                        <Form.Item
                            name="wslDistro"
                            label={t('connection.wsl_distro')}
                            rules={[{ required: true, message: t('connection.wsl_distro_required') }]}
                        >
                            <Select
                                placeholder={t('connection.wsl_distro_placeholder')}
                                options={wslDistros.map(d => ({ label: d, value: d }))}
                                onChange={(distro) => {
                                    const currentName = form.getFieldValue('name');
                                    if (!currentName || currentName.startsWith('WSL - ')) {
                                        form.setFieldsValue({ name: `WSL - ${distro}` });
                                    }
                                }}
                            />
                        </Form.Item>
                        <Form.Item
                            name="wslUser"
                            label={t('connection.wsl_user')}
                            extra={t('connection.wsl_user_extra')}
                        >
                            <Input placeholder="root / ubuntu / default" />
                        </Form.Item>
                    </>
                )}

                {/* Host & Port */}
                {connectionType !== 'wsl' && (
                    <Space style={{ display: 'flex' }} align="start">
                        <Form.Item
                            name="host"
                            label={t('connection.host')}
                            rules={[{ required: true, message: t('connection.host_required') }]}
                            style={{ flex: 1 }}
                        >
                            <Input placeholder={t('connection.host_placeholder')} />
                        </Form.Item>
                        <Form.Item
                            name="port"
                            label={t('connection.port')}
                            style={{ width: 100 }}
                        >
                            <InputNumber
                                placeholder={connectionType === 'rdp' ? '3389' : '22'}
                                min={1}
                                max={65535}
                                style={{ width: '100%' }}
                            />
                        </Form.Item>
                    </Space>
                )}

                {/* Environment & Tags */}
                <Space style={{ display: 'flex' }} align="start">
                    <Form.Item
                        name="environment"
                        label="Ambiente"
                        style={{ width: 160 }}
                    >
                        <Select
                            options={[
                                { label: '🔴 Produção', value: 'production' },
                                { label: '🟡 Staging', value: 'staging' },
                                { label: '🟢 Dev', value: 'development' },
                                { label: '⚪ Outros', value: 'other' },
                            ]}
                        />
                    </Form.Item>
                    <Form.Item
                        name="tags"
                        label="Tags / Etiquetas"
                        style={{ flex: 1 }}
                    >
                        <Select
                            mode="tags"
                            placeholder="Digite e Enter (ex: web, db, aws)"
                            tokenSeparators={[',']}
                        />
                    </Form.Item>
                </Space>

                {/* SSH specific fields */}
                {connectionType === 'ssh' && (
                    <>
                        {/* User */}
                        <Form.Item
                            name="user"
                            label={t('connection.user')}
                            rules={[{ required: true, message: t('connection.user_required') }]}
                        >
                            <Input placeholder={t('connection.user_placeholder')} />
                        </Form.Item>

                        {/* Auth Method */}
                        <Form.Item name="authMethod" label={t('connection.auth_method')}>
                            <Radio.Group>
                                <Radio value="password">
                                    <Space>
                                        <LockOutlined />
                                        {t('connection.password')}
                                    </Space>
                                </Radio>
                                <Radio value="key">
                                    <Space>
                                        <KeyOutlined />
                                        {t('connection.private_key')}
                                    </Space>
                                </Radio>
                            </Radio.Group>
                        </Form.Item>

                        {/* Password or Key Path */}
                        {authMethod === 'password' ? (
                            <Form.Item label={isEditing ? t('connection.password') : `${t('connection.password')} *`}>
                                <Input.Password
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={isEditing ? t('connection.password_keep') : t('connection.password_ssh')}
                                />
                            </Form.Item>
                        ) : (
                            <Form.Item
                                name="keyPath"
                                label={t('connection.key_path')}
                                rules={[{ required: authMethod === 'key', message: t('connection.key_path_required') }]}
                            >
                                <Input placeholder={t('connection.key_path_placeholder')} />
                            </Form.Item>
                        )}

                        {/* Bastion / Jump Host */}
                        <Form.Item
                            name="bastionConnectionId"
                            label={
                                <Space>
                                    <BranchesOutlined />
                                    <span>{t('connection.bastion_gateway')}</span>
                                </Space>
                            }
                            tooltip={t('connection.bastion_tooltip')}
                        >
                            <Select
                                allowClear
                                placeholder={t('connection.direct_connection')}
                                options={[
                                    { label: t('connection.direct_connection'), value: '' },
                                    ...availableBastions.map((c) => ({
                                        label: `${c.name} (${c.user}@${c.host})`,
                                        value: c.id,
                                    })),
                                ]}
                            />
                        </Form.Item>
                    </>
                )}

                {/* RDP specific fields */}
                {connectionType === 'rdp' && (
                    <>
                        {/* RDP Auth Method */}
                        <Form.Item name="rdpAuthMethod" label={t('connection.rdp_auth_method')}>
                            <Radio.Group>
                                <Radio value="credentials">
                                    <Space>
                                        <LockOutlined />
                                        {t('connection.rdp_credentials')}
                                    </Space>
                                </Radio>
                                <Radio value="windows_auth">
                                    <Space>
                                        <DesktopOutlined />
                                        {t('connection.rdp_windows_auth')}
                                    </Space>
                                </Radio>
                            </Radio.Group>
                        </Form.Item>

                        {/* Credentials fields for RDP */}
                        {rdpAuthMethod === 'credentials' && (
                            <>
                                {/* Domain & User */}
                                <Space style={{ display: 'flex' }} align="start">
                                    <Form.Item
                                        name="domain"
                                        label={t('connection.domain')}
                                        style={{ width: 150 }}
                                    >
                                        <Input placeholder={t('connection.domain_placeholder')} />
                                    </Form.Item>
                                    <Form.Item
                                        name="user"
                                        label={t('connection.user')}
                                        rules={[{ required: true, message: t('connection.user_required') }]}
                                        style={{ flex: 1 }}
                                    >
                                        <Input placeholder={t('connection.user_placeholder_windows')} />
                                    </Form.Item>
                                </Space>

                                {/* Password */}
                                <Form.Item label={isEditing ? t('connection.password') : `${t('connection.password')} *`}>
                                    <Input.Password
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder={isEditing ? t('connection.password_keep') : t('connection.password_rdp')}
                                    />
                                </Form.Item>
                            </>
                        )}

                        {/* Windows Auth info */}
                        {rdpAuthMethod === 'windows_auth' && (
                            <Alert
                                type="info"
                                message={t('connection.windows_auth_info')}
                                showIcon
                                style={{ marginBottom: 16 }}
                            />
                        )}
                    </>
                )}

                {/* Container Engine preference (WSL only: wslc is local to this machine) */}
                {connectionType === 'wsl' && (
                    <Form.Item
                        name="containerEngine"
                        label={
                            <Space>
                                <ContainerOutlined />
                                <span>{t('connection.container_engine', 'Container Engine')}</span>
                            </Space>
                        }
                        extra={t('connection.container_engine_extra', 'Escolha entre detecção automática, Docker ou WSL Containers (wslc)')}
                    >
                        <Select
                            options={[
                                { label: t('connection.engine_auto', 'Automático (Detectar)'), value: 'auto' },
                                { label: 'Docker', value: 'docker' },
                                { label: 'WSL Containers (wslc)', value: 'wslc' },
                            ]}
                        />
                    </Form.Item>
                )}

                {/* Auto Connect */}
                <Form.Item name="autoConnect" valuePropName="checked">
                    <Checkbox>{t('connection.auto_connect')}</Checkbox>
                </Form.Item>

                {/* Error Message */}
                {error && (
                    <Alert
                        type="error"
                        message={error}
                        showIcon
                        style={{ marginBottom: 16 }}
                    />
                )}

                {/* Test Success */}
                {testResult === 'success' && (
                    <Alert
                        type="success"
                        message={t('connection.test_success')}
                        icon={<CheckCircleOutlined />}
                        showIcon
                    />
                )}
            </Form>
        </Modal>
    );
};
