import React, { useState, useEffect } from 'react';
import { Card, Col, Form, Row, Badge } from 'react-bootstrap';
import HkDataTable from '../../components/@hk-data-table';
import { getV2Campaigns } from '../../lib/api';
import moment from 'moment';

const statusFormater = (cell) => {
    return cell.map((data, indx) => {
        let variant = 'secondary';
        if (data === 'approved') variant = 'success';
        if (data === 'pending') variant = 'warning';
        if (data === 'rejected') variant = 'danger';
        if (data === 'posted') variant = 'primary';
        return <Badge bg={variant} key={indx}>{data.toUpperCase()}</Badge>
    });
}

const contentFormater = (cell) => {
    return cell.map((data, indx) => (
        <div key={indx} style={{ maxWidth: '300px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {data}
        </div>
    ));
}

const columns = [
    { accessor: "platform", title: "Platform", sort: true },
    { accessor: "content", title: "Content", sort: true, cellFormatter: contentFormater },
    { accessor: "status", title: "Status", sort: true, cellFormatter: statusFormater },
    { accessor: "created_at", title: "Date", sort: true },
];

const CampaignTable = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [campaigns, setCampaigns] = useState([]);

    useEffect(() => {
        getV2Campaigns({ limit: 50 }).then(res => {
            const formatted = res.map(c => ({
                platform: c.platform,
                content: [c.content],
                status: [c.status],
                created_at: moment(c.created_at).format('MMM DD, YYYY HH:mm')
            }));
            setCampaigns(formatted);
        }).catch(err => console.error(err));
    }, []);

    return (
        <Card className="card-border mb-0 h-100">
            <Card.Header className="card-header-action">
                <h6>Recent Campaigns</h6>
            </Card.Header>
            <Card.Body>
                <Row className="mb-3">
                    <Col sm={12} className="text-right d-flex justify-content-end">
                        <Form.Control
                            size='sm'
                            type='search'
                            placeholder='Search'
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </Col>
                </Row>
                <div className="contact-list-view">
                    <HkDataTable
                        column={columns}
                        rowData={campaigns}
                        rowSelection={false}
                        rowsPerPage={10}
                        searchQuery={searchTerm}
                        paginatorSize="sm"
                        classes="display pb-30"
                        responsive
                    />
                </div>
            </Card.Body>
        </Card>
    );
}

export default CampaignTable;
