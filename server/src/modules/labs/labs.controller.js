import { labsService } from './labs.service.js';
import { audit } from '../audit/audit.service.js';

class LabsController {
  async getAllLabs(req, res) {
    const data = await labsService.getAllLabs(req.user, req.validQuery);
    res.status(200).json({ success: true, data });
  }

  async getLabById(req, res) {
    const data = await labsService.getLabById(req.params.id, req.user);
    res.status(200).json({ success: true, data });
  }

  async createLab(req, res) {
    const data = await labsService.createLab(req.body);
    await audit(req.user, 'lab.create', { targetType: 'lab', targetId: data.id, detail: { title: data.title } });
    res.status(201).json({ success: true, message: 'สร้างโจทย์แล็บสำเร็จ', data });
  }

  async updateLab(req, res) {
    const data = await labsService.updateLab(req.params.id, req.body);
    await audit(req.user, 'lab.update', { targetType: 'lab', targetId: data.id, detail: { title: data.title, fields: Object.keys(req.body) } });
    res.status(200).json({ success: true, message: 'แก้ไขโจทย์แล็บสำเร็จ', data });
  }

  async toggleLabActive(req, res) {
    const data = await labsService.toggleLabActive(req.params.id);
    await audit(req.user, data.isActive ? 'lab.show' : 'lab.hide', { targetType: 'lab', targetId: data.id, detail: { title: data.title } });
    res.status(200).json({ success: true, message: 'ปรับสถานะโจทย์แล็บสำเร็จ', data });
  }

  async resetLabSolves(req, res) {
    const data = await labsService.resetLabSolves(req.params.id);
    res.status(200).json({ success: true, message: data.message, data });
  }

  async deleteLab(req, res) {
    const data = await labsService.deleteLab(req.params.id);
    await audit(req.user, 'lab.delete', { targetType: 'lab', targetId: req.params.id });
    res.status(200).json({ success: true, message: data.message });
  }
}

export default new LabsController();
