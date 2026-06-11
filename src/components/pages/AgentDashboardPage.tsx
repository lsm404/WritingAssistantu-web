import { useEffect, useMemo, useState } from "react";
import { Table, Tag, Typography, Card, Space, message, Statistic, Row, Col, Button, Select, Popconfirm } from "antd";
import { CrownOutlined, CalendarOutlined, TeamOutlined } from "@ant-design/icons";
import type { AuthUser, MembershipPlan, UserMembership } from "../../lib/types";

const { Title, Text } = Typography;

interface AgentUser {
  id: string;
  email: string;
  displayName: string;
  status: string;
  createdAt: string;
  membership: UserMembership | null;
}

interface Props {
  authToken: string;
  baseUrl: string;
  currentUser: AuthUser | null;
}

export function AgentDashboardPage({ authToken, baseUrl, currentUser }: Props) {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AgentUser[]>([]);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [busyUserId, setBusyUserId] = useState("");
  const [selectedPlanByUser, setSelectedPlanByUser] = useState<Record<string, string>>({});

  const canGrantMembership = Boolean(currentUser?.ownedAgent?.canGrantMembership);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void (async () => {
        setLoading(true);
        try {
          const [plansRes, usersRes] = await Promise.all([
            fetch(`${baseUrl}/v1/plans`, { cache: "no-store" }),
            fetch(`${baseUrl}/v1/agent/my-users`, {
              headers: {
                Authorization: `Bearer ${authToken}`,
              },
            }),
          ]);

          const plansData = await plansRes.json();
          const usersData = await usersRes.json();

          if (plansRes.ok && !plansData.error) {
            setPlans(plansData.plans || []);
          } else {
            message.error(plansData.error || "套餐加载失败");
          }

          if (!usersRes.ok || usersData.error) {
            throw new Error(usersData.error || "加载失败");
          }
          setUsers(usersData.users || []);
        } catch (error) {
          message.error(error instanceof Error ? error.message : "加载失败");
        } finally {
          setLoading(false);
        }
      })();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authToken, baseUrl]);

  const activeVipCount = useMemo(() => users.filter((user) => user.membership?.isActive).length, [users]);

  const grantMembership = async (user: AgentUser) => {
    const planCode = selectedPlanByUser[user.id] || plans[0]?.code || "";
    if (!planCode) {
      message.warning("请先选择会员套餐");
      return;
    }

    setBusyUserId(user.id);
    try {
      const res = await fetch(`${baseUrl}/v1/admin/users/${user.id}/membership`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ planCode }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "开通失败");
      }
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, membership: data.membership ?? null } : item,
        ),
      );
      message.success("会员已开通");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "开通失败");
    } finally {
      setBusyUserId("");
    }
  };

  const revokeMembership = async (user: AgentUser) => {
    setBusyUserId(user.id);
    try {
      const res = await fetch(`${baseUrl}/v1/admin/users/${user.id}/membership`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || "关闭失败");
      }
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id
            ? {
                ...item,
                membership: item.membership
                  ? { ...item.membership, isActive: false, status: "cancelled" }
                  : null,
              }
            : item,
        ),
      );
      message.success("会员已关闭");
    } catch (error) {
      message.error(error instanceof Error ? error.message : "关闭失败");
    } finally {
      setBusyUserId("");
    }
  };

  const columns = [
    {
      title: "创作者",
      key: "user",
      render: (record: AgentUser) => (
        <Space direction="vertical" size={0}>
          <Text strong>{record.displayName}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{record.email}</Text>
        </Space>
      ),
    },
    {
      title: "会员状态",
      key: "membership",
      render: (record: AgentUser) => {
        const isActive = record.membership?.isActive;
        return (
          <Tag color={isActive ? "gold" : "default"} icon={isActive ? <CrownOutlined /> : null}>
            {isActive ? record.membership?.plan.name : "普通用户"}
          </Tag>
        );
      },
    },
    {
      title: "注册时间",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (val: string) => (
        <Space size={4}>
          <CalendarOutlined style={{ color: "#94a3b8" }} />
          <Text type="secondary">{new Date(val).toLocaleDateString()}</Text>
        </Space>
      ),
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      render: (status: string) => (
        <Tag color={status === "active" ? "green" : "red"}>
          {status === "active" ? "正常" : "禁用"}
        </Tag>
      ),
    },
    ...(canGrantMembership
      ? [
          {
            title: "会员操作",
            key: "actions",
            render: (record: AgentUser) => (
              <Space wrap>
                <Select
                  size="small"
                  value={selectedPlanByUser[record.id] || plans[0]?.code}
                  style={{ width: 180 }}
                  options={plans.map((plan) => ({
                    label: plan.name,
                    value: plan.code,
                  }))}
                  onChange={(value) =>
                    setSelectedPlanByUser((current) => ({ ...current, [record.id]: value }))
                  }
                  disabled={busyUserId === record.id || plans.length === 0}
                />
                <Popconfirm
                  title="确认开通这个会员套餐吗？"
                  okText="开通"
                  cancelText="取消"
                  onConfirm={() => void grantMembership(record)}
                >
                  <Button
                    size="small"
                    type="primary"
                    disabled={busyUserId === record.id || plans.length === 0}
                    loading={busyUserId === record.id}
                  >
                    开通会员
                  </Button>
                </Popconfirm>
                {record.membership?.isActive ? (
                  <Popconfirm
                    title="确认关闭这个用户的会员吗？"
                    okText="关闭"
                    cancelText="取消"
                    onConfirm={() => void revokeMembership(record)}
                  >
                    <Button
                      size="small"
                      danger
                      disabled={busyUserId === record.id}
                    >
                      关闭会员
                    </Button>
                  </Popconfirm>
                ) : null}
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="page-container agent-dashboard">
      <div className="page-content" style={{ padding: "24px" }}>
        <div style={{ marginBottom: 24 }}>
          <Space align="center" size={12} wrap>
            <Title level={3} style={{ margin: 0 }}>代理管理中心</Title>
            <Tag color={canGrantMembership ? "processing" : "default"}>
              {canGrantMembership ? "已开启会员操作权限" : "未开启会员操作权限"}
            </Tag>
          </Space>
          <Text type="secondary">查看并管理通过您的注册码加入的创作者。</Text>
        </div>

        <Row gutter={16} style={{ marginBottom: 24 }}>
          <Col span={8}>
            <Card bordered={false} className="premium-card">
              <Statistic
                title="邀请用户"
                value={users.length}
                prefix={<TeamOutlined />}
                valueStyle={{ color: "#438c61" }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card bordered={false} className="premium-card">
              <Statistic
                title="活跃会员"
                value={activeVipCount}
                prefix={<CrownOutlined />}
                valueStyle={{ color: "#d97706" }}
              />
            </Card>
          </Col>
        </Row>

        <Card bordered={false} className="premium-card">
          <Table
            loading={loading}
            dataSource={users}
            columns={columns}
            rowKey="id"
            pagination={{ pageSize: 10 }}
          />
        </Card>
      </div>
    </div>
  );
}
